require("@dotenvx/dotenvx").config();
const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");
const { createClient } = require("@supabase/supabase-js");
const {
  loadTemplate,
  getUsersForAudience,
  getUniversityBreakdown,
  personalize,
  htmlToText,
  getLogoAttachment,
  AUDIENCE_NAMES,
} = require("./emailUtils");

// Labels shown in the interactive picker for audiences that need one.
// Anything in AUDIENCE_NAMES without an entry here just shows its raw
// name — so a newly-added audience in emailUtils.js still appears
// here with no further changes needed.
const AUDIENCE_LABELS = {
  all: "🌍  Everyone (confirmed + unconfirmed emails)",
  confirmed: "✅  Confirmed Emails Only",
  unconfirmed: "📪  Unconfirmed Emails Only (verification nudges)",
  specific_uni: "🏫  Specific University",
  dormant: "💤  Dormant (30+ days inactive)",
};

const CAMPAIGNS_DIR = path.join(__dirname, "campaigns");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  pool: true,
  maxConnections: 3,
  maxMessages: 100,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// ==========================================
// SEND LOG (idempotency)
// Every real (non-test) send is recorded in public.campaign_sends,
// keyed by (campaign_key, user_id). Re-running with the SAME key skips
// everyone already marked "sent", so a crash or a retry can never
// double-email people. A NEW key means a brand-new send.
// Table definition: sql/001_campaign_sends.sql
// ==========================================
function defaultCampaignKey(label) {
  // en-CA formats as YYYY-MM-DD; Lagos date so the key matches your calendar.
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
  }).format(new Date());
  return `${label}-${day}`;
}

async function fetchSentUserIds(campaignKey) {
  const sentIds = new Set();
  const pageSize = 1000; // Supabase caps a response at 1,000 rows by default
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("campaign_sends")
      .select("user_id")
      .eq("campaign_key", campaignKey)
      .eq("status", "sent")
      .order("user_id")
      .range(from, from + pageSize - 1);
    if (error)
      throw new Error(`Reading campaign_sends failed: ${error.message}`);
    data.forEach((row) => sentIds.add(row.user_id));
    if (data.length < pageSize) return sentIds;
  }
}

async function recordSend(campaignKey, userId, status, errorMessage = null) {
  const row = {
    campaign_key: campaignKey,
    user_id: userId,
    status,
    error: errorMessage ? String(errorMessage).slice(0, 500) : null,
    updated_at: new Date().toISOString(),
  };
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const { error } = await supabase
      .from("campaign_sends")
      .upsert(row, { onConflict: "campaign_key,user_id" });
    if (!error) return;
    lastError = error;
  }
  throw new Error(
    `Could not write to campaign_sends (${lastError.message}). Stopping so nobody ` +
      `gets a duplicate; re-run with the same campaign key to resume.`,
  );
}

// ==========================================
// CORE SEND LOOP
// ==========================================
async function sendCampaign({
  subject,
  html,
  text,
  attachments = [],
  audience = "all",
  university = null,
  rateLimitMs = 10000,
  campaignKey = null,
}) {
  if (!subject) throw new Error("subject is required.");
  if (!html) throw new Error("html is required.");

  const dryRun = process.env.DRY_RUN === "true";
  const effectiveAudience = dryRun ? "test" : audience;
  if (dryRun) console.log("🛡️  DRY_RUN active — forcing test-only audience.");

  console.log(
    `🔍 Resolving audience: ${effectiveAudience}${university ? ` (${university})` : ""}`,
  );
  const targetUsers = await getUsersForAudience(
    supabase,
    effectiveAudience,
    university,
    process.env.TEST_EMAIL || process.env.EMAIL_USER,
  );

  console.log(`👤 Target recipient pool size: ${targetUsers.length} user(s).`);
  if (targetUsers.length === 0) {
    console.log("⚠️  No valid recipients identified. Aborting.");
    return { sent: 0, failed: 0 };
  }

  // Real sends are tracked in the send log. Test / dry-run sends are NOT,
  // so a preview to yourself never "uses up" a campaign key.
  const useSendLog = effectiveAudience !== "test";
  let recipients = targetUsers;
  let skipped = 0;
  if (useSendLog) {
    if (!campaignKey)
      throw new Error("campaignKey is required for non-test sends.");
    const alreadySent = await fetchSentUserIds(campaignKey);
    recipients = targetUsers.filter((u) => !alreadySent.has(u.id));
    skipped = targetUsers.length - recipients.length;
    console.log(
      `🧾 Send log [${campaignKey}]: ${skipped} already sent, ${recipients.length} remaining.`,
    );
    if (recipients.length === 0) {
      console.log("✅ Nothing left to send for this campaign key.");
      return { sent: 0, failed: 0, skipped };
    }
  }

  // UniLife's own logo is embedded for every send by default, on top
  // of whatever attachments the campaign itself supplies (e.g. a
  // partner logo like OOU's).
  const logo = getLogoAttachment();
  const finalAttachments = logo ? [logo, ...attachments] : attachments;
  if (logo) console.log(`🖼️  Embedding inline logo: ${logo.filename}`);
  attachments.forEach((a) =>
    console.log(`🖼️  Embedding campaign attachment: ${a.filename}`),
  );

  console.log(`\n🚀 Sending — ${recipients.length} recipient(s)...`);
  console.log(`   Subject : ${subject}\n`);

  let sent = 0;
  let failed = 0;

  for (let i = 0; i < recipients.length; i++) {
    const target = recipients[i];

    const personalizedSubject = personalize(subject, target.firstName);
    const personalizedHtml = personalize(html, target.firstName);
    const personalizedText = personalize(
      text || htmlToText(html),
      target.firstName,
    );

    let delivered = false;
    try {
      await transporter.sendMail({
        from: '"UniLife Campus" <unilife.edu.org@gmail.com>',
        to: target.email,
        subject: personalizedSubject,
        html: personalizedHtml,
        text: personalizedText,
        attachments: finalAttachments,
      });
      delivered = true;
    } catch (err) {
      failed++;
      console.error(
        `  ❌ [${i + 1}/${recipients.length}] ✗ ${target.email} — ${err.message}`,
      );
      // Best effort: a "failed" row lets the next run retry this person.
      if (useSendLog) {
        await recordSend(campaignKey, target.id, "failed", err.message).catch(
          () => {},
        );
      }
    }

    if (delivered) {
      sent++;
      console.log(
        `  ✅ [${i + 1}/${recipients.length}] → ${target.email} (${target.firstName})`,
      );

      // Deliberately OUTSIDE the try/catch above: if we can't record a
      // successful send, stop the whole run (fail closed) rather than
      // risk emailing this person again on a retry.
      if (useSendLog) await recordSend(campaignKey, target.id, "sent");

      if (i < recipients.length - 1 && !dryRun) {
        await new Promise((r) => setTimeout(r, rateLimitMs));
      }
    }
  }

  console.log("\n─────────────────────────────────");
  console.log(`🎉 Blast complete!`);
  console.log(`   Sent   : ${sent}`);
  console.log(`   Failed : ${failed}`);
  if (skipped) console.log(`   Skipped : ${skipped} (already sent earlier)`);
  console.log("─────────────────────────────────\n");

  return { sent, failed, skipped };
}

// ==========================================
// CONTENT LOADERS
// A "campaign" is now a FOLDER: campaigns/<name>/main.js, which
// require()'s its own colocated index.html however it likes (usually
// via fs.readFileSync(path.join(__dirname, "index.html"))). A "raw
// template" is unchanged — a standalone .html file from /emails, sent
// as-is with a subject you supply, for one-off sends not worth a full
// campaign folder.
// ==========================================
function loadCampaignContent(campaignName) {
  const mainPath = path.join(CAMPAIGNS_DIR, campaignName, "main.js");
  if (!fs.existsSync(mainPath)) {
    throw new Error(
      `No campaign found at campaigns/${campaignName}/main.js. Available: ${getAvailableCampaigns().join(", ")}`,
    );
  }
  const { subject, html, text, attachments } = require(mainPath);
  return { subject, html, text, attachments: attachments || [] };
}

function loadRawTemplateContent(templateFile, subject) {
  if (!subject)
    throw new Error("A subject is required when sending a raw template.");
  const html = loadTemplate(templateFile);
  return { subject, html, text: htmlToText(html), attachments: [] };
}

function getAvailableCampaigns() {
  if (!fs.existsSync(CAMPAIGNS_DIR)) return [];
  return fs
    .readdirSync(CAMPAIGNS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .filter((entry) =>
      fs.existsSync(path.join(CAMPAIGNS_DIR, entry.name, "main.js")),
    )
    .map((entry) => entry.name);
}

// ==========================================
// NON-INTERACTIVE ENTRY
// ==========================================
async function runNonInteractive() {
  const campaign = process.env.CAMPAIGN || process.argv[2] || null;
  const templateFile = process.env.TEMPLATE_FILE || null;
  const subjectOverride = process.env.SUBJECT || null;
  const audience = process.env.AUDIENCE || "all";
  const university = process.env.UNIVERSITY || null;

  let content;
  if (campaign) {
    console.log(`📡 Loading campaign: ${campaign}`);
    content = loadCampaignContent(campaign);
    if (subjectOverride) content.subject = subjectOverride;
  } else if (templateFile) {
    console.log(`📄 Loading raw template: ${templateFile}`);
    content = loadRawTemplateContent(templateFile, subjectOverride);
  } else {
    throw new Error(
      "Nothing to send. Set CAMPAIGN=<name> (campaigns/<name>/main.js), or TEMPLATE_FILE=<file.html> plus SUBJECT=<text>.",
    );
  }

  const campaignKey =
    process.env.CAMPAIGN_KEY ||
    defaultCampaignKey(campaign || `template-${templateFile}`);

  await sendCampaign({ ...content, audience, university, campaignKey });
}

// ==========================================
// INTERACTIVE ENTRY
// ==========================================
async function runInteractive() {
  const { prompt } = require("enquirer");

  console.clear();
  console.log("╔══════════════════════════════════════╗");
  console.log("║     🚀  UNILIFE COMMAND CENTER       ║");
  console.log("╚══════════════════════════════════════╝\n");

  const campaigns = getAvailableCampaigns();
  if (campaigns.length === 0)
    throw new Error("No campaign folders found in /campaigns.");

  const { selectedCampaign } = await prompt({
    type: "select",
    name: "selectedCampaign",
    message: "Which campaign do you want to send?",
    choices: campaigns.map((c) => ({ name: c, message: `📦  ${c}` })),
  });

  const content = loadCampaignContent(selectedCampaign);
  const sourceLabel = `campaigns/${selectedCampaign}/main.js`;
  const sourceName = selectedCampaign;

  const { subject } = await prompt({
    type: "input",
    name: "subject",
    message: "Email subject line:",
    initial: content.subject,
  });
  content.subject = subject.trim() || content.subject;

  const { audience } = await prompt({
    type: "select",
    name: "audience",
    message: "Who is the target audience?",
    choices: [
      { name: "test", message: "🧪  Test Mode  (just my email)" },
      ...AUDIENCE_NAMES.map((name) => ({
        name,
        message: AUDIENCE_LABELS[name] || name,
      })),
    ],
  });

  let university = null;
  if (audience === "specific_uni") {
    console.log("\n🔍 Fetching university breakdown...");
    const breakdown = await getUniversityBreakdown(supabase);
    if (breakdown.length === 0) {
      throw new Error(
        "No schools found in email_audience — nobody has a school set.",
      );
    }

    const { selectedSchool } = await prompt({
      type: "select",
      name: "selectedSchool",
      message: "Which university?",
      choices: breakdown.map(({ university: uniName, count }) => ({
        name: uniName,
        message: `🏫  ${uniName}  (${count} recipient${count === 1 ? "" : "s"})`,
      })),
    });

    university = selectedSchool;
  }

  // Real sends are tracked in the send log under this key. Same key =
  // resume (already-sent people are skipped). New key = fresh send.
  let campaignKey = null;
  if (audience !== "test") {
    const answer = await prompt({
      type: "input",
      name: "campaignKey",
      message:
        "Campaign key (same = resume & skip already-sent, new = fresh send):",
      initial: defaultCampaignKey(sourceName),
    });
    campaignKey = answer.campaignKey.trim();
    if (!campaignKey) throw new Error("Campaign key cannot be empty.");
  }

  console.log("\n┌─────────────────────────────────────┐");
  console.log(`│  Source    : ${sourceLabel.padEnd(23)}│`);
  console.log(`│  Subject   : ${content.subject.slice(0, 23).padEnd(23)}│`);
  console.log(`│  Audience  : ${audience.padEnd(23)}│`);
  console.log(
    `│  Key       : ${(campaignKey || "(test - not logged)").slice(0, 23).padEnd(23)}│`,
  );
  console.log("└─────────────────────────────────────┘");

  const { confirm } = await prompt({
    type: "confirm",
    name: "confirm",
    message: `🚨 Send "${content.subject}" to audience "${audience}"? This cannot be undone.`,
    initial: false,
  });

  if (!confirm) {
    console.log("\n🛑 Aborted. No emails were sent.\n");
    return;
  }

  await sendCampaign({ ...content, audience, university, campaignKey });
}

// ==========================================
// ROUTER
// ==========================================
if (require.main === module) {
  (async () => {
    const hasNonInteractiveInputs = !!(
      process.env.CAMPAIGN ||
      process.env.TEMPLATE_FILE ||
      process.argv[2]
    );
    try {
      if (hasNonInteractiveInputs) {
        await runNonInteractive();
      } else {
        await runInteractive();
      }
    } catch (err) {
      if (err.message?.includes("canceled")) {
        console.log("\n🛑 Cancelled.\n");
      } else {
        console.error("\n❌ Error:", err.message);
        process.exitCode = 1;
      }
    } finally {
      // `pool: true` keeps its socket open for reuse, which keeps Node's
      // event loop alive with nothing left to do. Without this, the process
      // doesn't exit on its own — it waits for Gmail to close the idle
      // connection server-side, which is what the ~5 minute "hang" after
      // "Blast complete!" actually was. .close() is safe to call even if no
      // connection was ever opened (e.g. the 0-recipients early return).
      transporter.close();
    }
  })();
}

module.exports = {
  sendCampaign,
  loadCampaignContent,
  loadRawTemplateContent,
  getAvailableCampaigns,
};