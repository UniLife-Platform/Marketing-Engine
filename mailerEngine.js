require("@dotenvx/dotenvx").config();
const { createClient } = require("@supabase/supabase-js");
const nodemailer = require("nodemailer");
const {
  getUsersForAudience,
  loadTemplate,
  personalize,
  htmlToText,
  getLogoAttachment,
} = require("./emailUtils");

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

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

/**
 * Send a campaign.
 *
 * @param {Object} opts
 * @param {string} opts.templateFile   Filename inside /emails, e.g. "update.html"
 * @param {string} opts.subject        Subject line, supports {{FIRST_NAME}}
 * @param {"test"|"all"|"specific_uni"} [opts.audience="all"]
 * @param {string} [opts.university]   Required when audience is "specific_uni"
 * @param {string} [opts.textContent]  Optional explicit plain-text fallback
 * @param {Array}  [opts.extraAttachments]  Any additional nodemailer attachments
 * @param {number} [opts.rateLimitMs=10000]  Delay between sends
 */
async function sendBlast({
  templateFile,
  subject,
  audience = "all",
  university = null,
  textContent = null,
  extraAttachments = [],
  rateLimitMs = 10000,
} = {}) {
  try {
    if (!templateFile) throw new Error("templateFile is required (e.g. 'update.html').");
    if (!subject) throw new Error("subject is required.");

    const htmlTemplate = loadTemplate(templateFile);

    // DRY_RUN always wins, regardless of what audience was requested —
    // this protects real users the same way the old mock-data override did.
    const dryRun = process.env.DRY_RUN === "true";
    const effectiveAudience = dryRun ? "test" : audience;

    if (dryRun) {
      console.log("🛡️  DRY_RUN MODE IS ACTIVE: forcing test-only audience.");
    }

    console.log(
      `🔍 Resolving audience: ${effectiveAudience}${university ? ` (${university})` : ""}`
    );
    const targetUsers = await getUsersForAudience(
      supabase,
      effectiveAudience,
      university,
      process.env.TEST_EMAIL || process.env.EMAIL_USER
    );

    console.log(`👤 Target recipient pool size: ${targetUsers.length} user(s).`);
    if (targetUsers.length === 0) {
      console.log("⚠️ No valid recipients identified. Aborting execution pipeline.");
      return { sent: 0, failed: 0 };
    }

    // Auto-embed the UniLife logo as an inline (cid) attachment if it
    // exists in /emails — matches <img src="cid:unilifeLogo"> in the templates.
    const logo = getLogoAttachment();
    const attachments = logo ? [logo, ...extraAttachments] : extraAttachments;
    if (logo) console.log(`🖼️  Embedding inline logo: ${logo.filename}`);

    console.log(`\n🚀 Instantiating broadcast loop delivery across pool...`);
    let sent = 0;
    let failed = 0;

    for (let i = 0; i < targetUsers.length; i++) {
      const target = targetUsers[i];

      const personalizedSubject = personalize(subject, target.firstName);
      const personalizedHtml = personalize(htmlTemplate, target.firstName);
      const personalizedText = personalize(
        textContent || htmlToText(htmlTemplate),
        target.firstName
      );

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
        console.log(` ✅ [${i + 1}/${targetUsers.length}] Delivered to: ${target.email} (${target.firstName})`);

        if (i < targetUsers.length - 1 && !dryRun) {
          await new Promise((resolve) => setTimeout(resolve, rateLimitMs));
        }
      } catch (err) {
        failed++;
        console.error(` ❌ Non-fatal delivery failure at node ${target.email}:`, err.message);
      }
    }

    console.log("\n─────────────────────────────────");
    console.log(`🎉 SYSTEM METRIC: ALL CAMPAIGN EMAILS PROCESSED!`);
    console.log(`   Sent   : ${sent}`);
    console.log(`   Failed : ${failed}`);
    console.log("─────────────────────────────────\n");

    return { sent, failed };
  } catch (error) {
    console.error("❌ Critical System Failure inside Engine:", error.message);
    throw error;
  }
}

// Lets the file be run directly as a GitHub Actions step, config coming
// straight from workflow_dispatch inputs → env vars (see run-campaign.yml).
if (require.main === module) {
  sendBlast({
    templateFile: process.env.TEMPLATE_FILE,
    subject: process.env.SUBJECT,
    audience: process.env.AUDIENCE || "all",
    university: process.env.UNIVERSITY || null,
  }).catch(() => process.exit(1));
}

module.exports = { sendBlast };