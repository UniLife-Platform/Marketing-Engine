require("@dotenvx/dotenvx").config();
const fs = require("fs");
const path = require("path");
const { createClient } = require("@supabase/supabase-js");
const {
  loadTemplate,
  getUsersForAudience,
  getUniversityBreakdown,
  personalize,
  htmlToText,
  getLogoAttachment,
  ASSETS_DIR,
  AUDIENCE_NAMES,
} = require("./emailUtils");
const { getListIds, readRetiredUnsubscribes } = require("./lists");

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

// ==========================================
// SENDBYTE
// ==========================================
const API = "https://api.sendbyte.africa/v1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

// Only 429 (rate limited) is retried: retrying anything else on a POST
// could create or send something twice.
async function sendbyte(method, route, body) {
  const url = `${API}/brands/${env("SENDBYTE_BRAND_ID")}${route}`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${env("SENDBYTE_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60000),
    });
    if (res.status === 429 && attempt < 6) {
      await sleep(attempt * 5000);
      continue;
    }
    const raw = await res.text();
    if (!res.ok) {
      const err = new Error(`SendByte ${res.status} on ${route}: ${raw.slice(0, 300)}`);
      err.status = res.status;
      throw err;
    }
    return raw ? JSON.parse(raw) : {};
  }
}

// Converts a campaign's content to what SendByte expects, so the files in
// /campaigns don't need editing.
function prepareContent(str, attachments, isHtml) {
  const month = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "Africa/Lagos" }).format(new Date());
  const year = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "Africa/Lagos" }).format(new Date());
  let out = str
    .replace(/{{FIRST_NAME}}/g, "{{name}}")
    .replace(/{{MONTH_NAME}}/g, month)
    .replace(/{{MONTH_UPPER}}/g, month.toUpperCase())
    .replace(/{{YEAR}}/g, year);
  if (!isHtml) return out;

  out = out.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, (link) =>
    /unsubscribe/i.test(link)
      ? link.replace(/href=(["'])#\1/i, 'href="{{unsubscribe_url}}"')
      : link,
  );

  // Inline cid: images become hosted URLs under ASSET_BASE_URL (= /public).
  for (const a of attachments) {
    if (!a.cid || !out.includes(`cid:${a.cid}`)) continue;
    const relative = path
      .relative(path.dirname(ASSETS_DIR), path.resolve(a.path))
      .split(path.sep)
      .join("/");
    if (relative.startsWith("..")) throw new Error(`${a.filename} must be inside /public.`);
    const base = env("ASSET_BASE_URL").replace(/\/$/, "");
    out = out.split(`cid:${a.cid}`).join(`${base}/${encodeURI(relative)}`);
  }
  const missing = out.match(/cid:[\w.-]+/);
  if (missing) throw new Error(`No file found for image ${missing[0]}.`);
  return out;
}

// Takes out any hosted image that doesn't load, so nobody gets a broken one.
async function dropBrokenImages(html) {
  const urls = new Set([...html.matchAll(/<img\b[^>]*\bsrc="(https?:[^"]+)"/gi)].map((m) => m[1]));
  for (const url of urls) {
    let status;
    for (let attempt = 1; attempt <= 3 && status !== 200; attempt++) {
      if (attempt > 1) await sleep(2000);
      status = await fetch(url, { signal: AbortSignal.timeout(20000) }).then((r) => r.status, (e) => e.message);
    }
    if (status === 200) continue;
    console.warn(`⚠️  Image left out, it did not load (${status}): ${url.split("/").pop()}. Check ASSET_BASE_URL.`);
    html = html.replace(/<img\b[^>]*>/gi, (tag) => (tag.includes(`src="${url}"`) ? "" : tag));
  }
  return html;
}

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
    process.env.TEST_EMAIL,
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

  const logo = getLogoAttachment();
  const files = logo ? [logo, ...attachments] : attachments;
  const email = {
    subject: prepareContent(subject, files, false),
    html: await dropBrokenImages(prepareContent(html, files, true)),
    text: prepareContent(text || htmlToText(html), files, false),
  };
  const from = env("SENDBYTE_FROM");
  const listId = useSendLog ? getListIds().main : env("SENDBYTE_TEST_LIST_ID");
  const optedOut = useSendLog ? await readRetiredUnsubscribes() : new Set();

  // 1. Make sure everyone is on the list, and collect their subscriber ids.
  console.log(`\n📇 Syncing ${recipients.length} recipient(s) to SendByte...`);
  const ready = [];
  let notMailable = 0;
  let failed = 0;
  for (const user of recipients) {
    if (optedOut.has(user.email.trim().toLowerCase())) {
      notMailable++;
      console.log(`  ⏭️  user ${user.id}: unsubscribed on a retired list`);
      continue;
    }
    try {
      const sub = await sendbyte("POST", `/lists/${listId}/subscribers`, {
        email: user.email,
        name: user.firstName,
      });
      if (sub.id && !sub.skipped_reason && sub.status === "subscribed") {
        ready.push({ user, subscriberId: sub.id });
      } else {
        notMailable++;
        console.log(`  ⏭️  user ${user.id || "test"}: ${sub.skipped_reason || sub.status || "no subscriber id"}`);
      }
    } catch (err) {
      // Bad key, brand or list: every other call would fail the same way.
      if ([401, 403, 404].includes(err.status)) throw err;
      failed++;
      console.error(`  ❌ user ${user.id || "test"}: ${err.message}`);
    }
    await sleep(200);
  }

  // 2. One campaign per 1,000 people (SendByte's subscriber_ids limit).
  let sent = 0;
  for (let start = 0; start < ready.length; start += 1000) {
    const batch = ready.slice(start, start + 1000);
    const campaign = await sendbyte("POST", "/campaigns", {
      name: `${campaignKey || "test"} ${new Date().toISOString()}`,
      from,
      ...email,
    });
    const markSent = async () => {
      if (!useSendLog) return;
      for (const { user } of batch) await recordSend(campaignKey, user.id, "sent");
    };
    try {
      await sendbyte("POST", `/campaigns/${campaign.id}/send`, {
        list_ids: [listId],
        subscriber_ids: batch.map((r) => r.subscriberId),
      });
    } catch (err) {
      // The request may have gone through even though we got an error.
      const check = await sendbyte("GET", `/campaigns/${campaign.id}`).catch(() => null);
      if (check?.status === "draft") throw err;
      if (!["sending", "sent"].includes(check?.status)) {
        await markSent(); // fail closed: never risk a duplicate
        throw new Error(
          `Unsure whether campaign ${campaign.id} went out (${err.message}). ` +
            `Marked as sent; check the SendByte dashboard.`,
        );
      }
    }
    await markSent();
    sent += batch.length;
    console.log(`  ✅ Campaign ${campaign.id} queued for ${batch.length} recipient(s).`);
  }

  console.log("\n─────────────────────────────────");
  console.log(`🎉 Handed to SendByte`);
  console.log(`   Sent   : ${sent}`);
  console.log(`   Failed : ${failed}`);
  console.log(`   Skipped : ${skipped} (already sent earlier)`);
  console.log(`   Not mailable : ${notMailable} (unconfirmed / unsubscribed / bounced)`);
  console.log("─────────────────────────────────\n");

  if (sent === 0) {
    throw new Error("Nobody was emailed. See the reasons listed above.");
  }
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
    }
  })();
}

module.exports = {
  sendCampaign,
  loadCampaignContent,
  loadRawTemplateContent,
  getAvailableCampaigns,
};
