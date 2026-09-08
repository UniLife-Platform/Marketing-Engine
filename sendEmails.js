require("@dotenvx/dotenvx").config();
const nodemailer = require("nodemailer");
const { createClient } = require("@supabase/supabase-js");
const { prompt } = require("enquirer");
const fs = require("fs");
const path = require("path");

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
// SCAN /emails FOLDER DYNAMICALLY
// ==========================================
const EMAILS_DIR = path.join(__dirname, "emails");

function getAvailableTemplates() {
  if (!fs.existsSync(EMAILS_DIR)) {
    console.error(`\n❌ Could not find an /emails folder at: ${EMAILS_DIR}`);
    console.error(`   Create it and drop your .html files inside.\n`);
    process.exit(1);
  }

  const files = fs
    .readdirSync(EMAILS_DIR)
    .filter((f) => f.endsWith(".html"));

  if (files.length === 0) {
    console.error(`\n❌ No .html files found in ${EMAILS_DIR}\n`);
    process.exit(1);
  }

  return files;
}

function loadTemplate(filename) {
  const filepath = path.join(EMAILS_DIR, filename);
  return fs.readFileSync(filepath, "utf-8");
}

// Turn "holiday-email.html" → "Holiday Email"
function filenameToLabel(filename) {
  return filename
    .replace(".html", "")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// Turn "holiday-email.html" → suggested subject
function filenameToSubject(filename) {
  const name = filename.replace(".html", "").replace(/[-_]/g, " ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// ==========================================
// EXECUTION ENGINE
// ==========================================
async function executeEmailBlast(targetEmails, html, subject) {
  console.log(`\n🚀 Starting blast — ${targetEmails.length} recipient(s)...`);
  console.log(`   Subject : ${subject}`);
  console.log(`   From    : UniLife Campus <${process.env.EMAIL_USER}>\n`);

  let sent = 0;
  let failed = 0;

  for (let i = 0; i < targetEmails.length; i++) {
    const email = targetEmails[i];

    try {
      await transporter.sendMail({
        from: '"UniLife Campus" <unilife.edu.org@gmail.com>',
        to: email,
        subject,
        html,
      });

      sent++;
      console.log(`  ✅ [${i + 1}/${targetEmails.length}] → ${email}`);

      // Rate limiting — 10s gap between sends
      if (i < targetEmails.length - 1) {
        await new Promise((r) => setTimeout(r, 10000));
      }
    } catch (err) {
      failed++;
      console.error(`  ❌ [${i + 1}/${targetEmails.length}] ✗ ${email} — ${err.message}`);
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
        { name: "test",         message: "🧪  Test Mode  (just my email)" },
        { name: "all",          message: "🌍  All Registered Users" },
        { name: "specific_uni", message: "🏫  Specific University" },
      ],
    });

    let targetUni = null;
    if (audience === "specific_uni") {
      const { uni } = await prompt({
        type: "input",
        name: "uni",
        message: "Enter university name (e.g. Olabisi Onabanjo University):",
      });
      targetUni = uni.trim();

      if (!targetUni) {
        console.log("\n⚠️  University name cannot be empty. Aborting.\n");
        return;
      }
    }

    // ── STEP 4: Fetch users from Supabase ─────────────────────────────────
    console.log("\n🔍 Fetching user data from Supabase...");

    const { data: authData, error: authError } =
      await supabase.auth.admin.listUsers({ page: 1, perPage: 5000 });

    if (authError) throw authError;

    let finalEmails = [];

    if (audience === "test") {
      finalEmails = [process.env.TEST_EMAIL || process.env.EMAIL_USER];

    } else if (audience === "all") {
      finalEmails = authData.users
        .map((u) => u.email)
        .filter(Boolean);

    } else if (audience === "specific_uni") {
      const { data: profiles, error: profileError } = await supabase
        .from("profiles")
        .select("id")
        .ilike("university", `%${targetUni}%`);

      if (profileError) throw profileError;

      const profileIds = new Set(profiles.map((p) => p.id));

      finalEmails = authData.users
        .filter((u) => profileIds.has(u.id))
        .map((u) => u.email)
        .filter(Boolean);
    }

    finalEmails = [...new Set(finalEmails)]; // deduplicate

    if (finalEmails.length === 0) {
      console.log("\n⚠️  No users matched those criteria. Aborting.\n");
      return;
    }

    // ── STEP 5: Preview summary before sending ────────────────────────────
    console.log("\n┌─────────────────────────────────────┐");
    console.log(`│  Template  : ${selectedFile.padEnd(23)}│`);
    console.log(`│  Subject   : ${subject.slice(0, 23).padEnd(23)}│`);
    console.log(`│  Audience  : ${String(finalEmails.length + " recipients").padEnd(23)}│`);
    console.log("└─────────────────────────────────────┘");

    // ── STEP 6: Final confirmation ────────────────────────────────────────
    const { confirm } = await prompt({
      type: "confirm",
      name: "confirm",
      message: `🚨 Send "${subject}" to ${finalEmails.length} user(s)? This cannot be undone.`,
      initial: false,
    });

    if (!confirm) {
      console.log("\n🛑 Blast aborted. No emails were sent.\n");
      return;
    }

    // ── STEP 7: Load template and fire ───────────────────────────────────
    const html = loadTemplate(selectedFile);
    await executeEmailBlast(finalEmails, html, subject);

  } catch (err) {
    if (err.message?.includes("canceled")) {
      console.log("\n🛑 Cancelled.\n");
    } else {
      console.error("\n❌ Error:", err.message);
    }
  }
}

runCLI();