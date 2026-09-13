require("@dotenvx/dotenvx").config();
const nodemailer = require("nodemailer");
const { createClient } = require("@supabase/supabase-js");
const { prompt } = require("enquirer");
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

// ==========================================
// INITIALIZE SUPABASE & NODEMAILER
// ==========================================
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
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
// EXECUTION ENGINE
// ==========================================
async function executeEmailBlast(targetUsers, htmlTemplate, subject, attachments) {
  console.log(`\n🚀 Starting blast — ${targetUsers.length} recipient(s)...`);
  console.log(`   Subject : ${subject}`);
  console.log(`   From    : UniLife Campus <${process.env.EMAIL_USER}>\n`);

  let sent = 0;
  let failed = 0;

  for (let i = 0; i < targetUsers.length; i++) {
    const target = targetUsers[i];

    const personalizedSubject = personalize(subject, target.firstName);
    const personalizedHtml = personalize(htmlTemplate, target.firstName);
    const personalizedText = htmlToText(personalizedHtml);

    try {
      await transporter.sendMail({
        from: '"UniLife Campus" <unilife.edu.org@gmail.com>',
        to: target.email,
        subject: personalizedSubject,
        html: personalizedHtml,
        text: personalizedText,
        attachments,
      });

      sent++;
      console.log(`  ✅ [${i + 1}/${targetUsers.length}] → ${target.email} (${target.firstName})`);

      // Rate limiting — 10s gap between sends
      if (i < targetUsers.length - 1) {
        await new Promise((r) => setTimeout(r, 10000));
      }
    } catch (err) {
      failed++;
      console.error(`  ❌ [${i + 1}/${targetUsers.length}] ✗ ${target.email} — ${err.message}`);
    }
  }

  console.log("\n─────────────────────────────────");
  console.log(`🎉 Blast complete!`);
  console.log(`   Sent   : ${sent}`);
  console.log(`   Failed : ${failed}`);
  console.log("─────────────────────────────────\n");
}

// ==========================================
// INTERACTIVE CLI
// ==========================================
async function runCLI() {
  console.clear();
  console.log("╔══════════════════════════════════════╗");
  console.log("║     🚀  UNILIFE COMMAND CENTER       ║");
  console.log("╚══════════════════════════════════════╝\n");

  try {
    // ── STEP 1: Scan /emails and let user pick a file ──────────────────────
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

    // ── STEP 2: Confirm or edit subject line ───────────────────────────────
    const { subject } = await prompt({
      type: "input",
      name: "subject",
      message: "Email subject line:",
      initial: filenameToSubject(selectedFile),
    });

    if (!subject.trim()) {
      console.log("\n⚠️  Subject cannot be empty. Aborting.\n");
      return;
    }

    // ── STEP 3: Choose target audience ────────────────────────────────────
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

      if (!university) {
        console.log("\n⚠️  University name cannot be empty. Aborting.\n");
        return;
      }
    }

    // ── STEP 4: Resolve recipients (shared logic with mailerEngine.js) ────
    console.log("\n🔍 Fetching user data from Supabase...");
    const targetUsers = await getUsersForAudience(
      supabase,
      audience,
      university,
      process.env.TEST_EMAIL || process.env.EMAIL_USER
    );

    if (targetUsers.length === 0) {
      console.log("\n⚠️  No users matched those criteria. Aborting.\n");
      return;
    }

    // ── STEP 5: Preview summary before sending ────────────────────────────
    console.log("\n┌─────────────────────────────────────┐");
    console.log(`│  Template  : ${selectedFile.padEnd(23)}│`);
    console.log(`│  Subject   : ${subject.slice(0, 23).padEnd(23)}│`);
    console.log(`│  Audience  : ${String(targetUsers.length + " recipients").padEnd(23)}│`);
    console.log("└─────────────────────────────────────┘");

    // ── STEP 6: Final confirmation ────────────────────────────────────────
    const { confirm } = await prompt({
      type: "confirm",
      name: "confirm",
      message: `🚨 Send "${subject}" to ${targetUsers.length} user(s)? This cannot be undone.`,
      initial: false,
    });

    if (!confirm) {
      console.log("\n🛑 Blast aborted. No emails were sent.\n");
      return;
    }

    // ── STEP 7: Load template, embed logo, and fire ────────────────────────
    const htmlTemplate = loadTemplate(selectedFile);
    const logo = getLogoAttachment(); // auto-embeds emails/UniLife.png as cid:unilifeLogo
    await executeEmailBlast(targetUsers, htmlTemplate, subject, logo ? [logo] : []);
  } catch (err) {
    if (err.message?.includes("canceled")) {
      console.log("\n🛑 Cancelled.\n");
    } else {
      console.error("\n❌ Error:", err.message);
    }
  }
}

runCLI();