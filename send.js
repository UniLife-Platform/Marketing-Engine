require("@dotenvx/dotenvx").config();
const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");
const { createClient } = require("@supabase/supabase-js");
const {
  getAvailableTemplates,
  loadTemplate,
  filenameToLabel,
  filenameToSubject,
  getUsersForAudience,
  personalize,
  htmlToText,
  getLogoAttachment,
} = require("./emailUtils");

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
// CORE SEND LOOP — unchanged from before.
// ==========================================
async function sendCampaign({
  subject,
  html,
  text,
  attachments = [],
  audience = "all",
  university = null,
  rateLimitMs = 10000,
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

  // UniLife's own logo is embedded for every send by default, on top
  // of whatever attachments the campaign itself supplies (e.g. a
  // partner logo like OOU's).
  const logo = getLogoAttachment();
  const finalAttachments = logo ? [logo, ...attachments] : attachments;
  if (logo) console.log(`🖼️  Embedding inline logo: ${logo.filename}`);
  attachments.forEach((a) =>
    console.log(`🖼️  Embedding campaign attachment: ${a.filename}`),
  );

  console.log(`\n🚀 Sending — ${targetUsers.length} recipient(s)...`);
  console.log(`   Subject : ${subject}\n`);

  let sent = 0;
  let failed = 0;

  for (let i = 0; i < targetUsers.length; i++) {
    const target = targetUsers[i];

    const personalizedSubject = personalize(subject, target.firstName);
    const personalizedHtml = personalize(html, target.firstName);
    const personalizedText = personalize(
      text || htmlToText(html),
      target.firstName,
    );

    try {
      await transporter.sendMail({
        from: '"UniLife Campus" <unilife.edu.org@gmail.com>',
        to: target.email,
        subject: personalizedSubject,
        html: personalizedHtml,
        text: personalizedText,
        attachments: finalAttachments,
      });

      sent++;
      console.log(
        `  ✅ [${i + 1}/${targetUsers.length}] → ${target.email} (${target.firstName})`,
      );

      if (i < targetUsers.length - 1 && !dryRun) {
        await new Promise((r) => setTimeout(r, rateLimitMs));
      }
    } catch (err) {
      failed++;
      console.error(
        `  ❌ [${i + 1}/${targetUsers.length}] ✗ ${target.email} — ${err.message}`,
      );
    }
  }

  console.log("\n─────────────────────────────────");
  console.log(`🎉 Blast complete!`);
  console.log(`   Sent   : ${sent}`);
  console.log(`   Failed : ${failed}`);
  console.log("─────────────────────────────────\n");

  return { sent, failed };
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

  await sendCampaign({ ...content, audience, university });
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

  const { sourceType } = await prompt({
    type: "select",
    name: "sourceType",
    message: "What do you want to send?",
    choices: [
      {
        name: "campaign",
        message: "📦  A campaign folder (campaigns/<name>/main.js)",
      },
      { name: "raw", message: "📄  A raw template file (emails/*.html)" },
    ],
  });

  let content;
  let sourceLabel;

  if (sourceType === "campaign") {
    const campaigns = getAvailableCampaigns();
    if (campaigns.length === 0)
      throw new Error("No campaign folders found in /campaigns.");

    const { selectedCampaign } = await prompt({
      type: "select",
      name: "selectedCampaign",
      message: "Which campaign?",
      choices: campaigns.map((c) => ({ name: c, message: `📦  ${c}` })),
    });

    content = loadCampaignContent(selectedCampaign);
    sourceLabel = `campaigns/${selectedCampaign}/main.js`;

    const { subject } = await prompt({
      type: "input",
      name: "subject",
      message: "Email subject line:",
      initial: content.subject,
    });
    content.subject = subject.trim() || content.subject;
  } else {
    const templateFiles = getAvailableTemplates();

    const { selectedFile } = await prompt({
      type: "select",
      name: "selectedFile",
      message: "Which email template are we sending?",
      choices: templateFiles.map((f) => ({
        name: f,
        message: `📄  ${filenameToLabel(f)}   (${f})`,
      })),
    });

    const { subject } = await prompt({
      type: "input",
      name: "subject",
      message: "Email subject line:",
      initial: filenameToSubject(selectedFile),
    });

    if (!subject.trim()) throw new Error("Subject cannot be empty.");

    content = loadRawTemplateContent(selectedFile, subject.trim());
    sourceLabel = `emails/${selectedFile}`;
  }

  const { audience } = await prompt({
    type: "select",
    name: "audience",
    message: "Who is the target audience?",
    choices: [
      { name: "test", message: "🧪  Test Mode  (just my email)" },
      { name: "all", message: "🌍  All Registered Users" },
      { name: "specific_uni", message: "🏫  Specific University" },
    ],
  });

  let university = null;
  if (audience === "specific_uni") {
    const { uni } = await prompt({
      type: "input",
      name: "uni",
      message: "Enter university name (e.g. Olabisi Onabanjo University):",
    });
    university = uni.trim();
    if (!university) throw new Error("University name cannot be empty.");
  }

  console.log("\n┌─────────────────────────────────────┐");
  console.log(`│  Source    : ${sourceLabel.padEnd(23)}│`);
  console.log(`│  Subject   : ${content.subject.slice(0, 23).padEnd(23)}│`);
  console.log(`│  Audience  : ${audience.padEnd(23)}│`);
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

  await sendCampaign({ ...content, audience, university });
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
        process.exit(1);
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
