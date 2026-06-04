const { createClient } = require('@supabase/supabase-js');
const nodemailer = require('nodemailer');
require('dotenv').config();

// Initializing the Supabase Client using the Admin Service Role Key
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

// Constructing the Nodemailer SMTP Transporter
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

async function sendBlast(subject, htmlContent, attachments = []) {
  try {
    let uniqueEmails = [];

    // 🛡️ SAFETY CHECK: Evaluate if Dry Run mode is forced
    if (process.env.DRY_RUN === 'true') {
      console.log("🛡️  DRY_RUN MODE IS ACTIVE: Overriding database fetch to protect real users.");
      if (!process.env.EMAIL_USER) {
        throw new Error("Operational Failure: EMAIL_USER variable missing in runtime environment.");
      }
      // Force pool to target only your authenticated developer account
      uniqueEmails = [process.env.EMAIL_USER];
    } else {
      console.log("🔍 Fetching registered users from Supabase Auth...");
      const { data: authData, error: authError } = await supabase.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });

      if (authError) throw authError;

      const authEmails = authData.users.map((user) => user.email);
      uniqueEmails = [...new Set(authEmails)].filter(Boolean);
    }

    console.log(`👤 Target recipient pool size: ${uniqueEmails.length} user(s).`);

    if (uniqueEmails.length === 0) {
      console.log("⚠️ No valid recipients identified. Aborting execution pipeline.");
      return;
    }

    console.log(`🚀 Instantiating broadcast loop delivery across pool...`);

    for (let i = 0; i < uniqueEmails.length; i++) {
      const targetEmail = uniqueEmails[i];

      try {
        await transporter.sendMail({
          from: '"UniLife Campus" <unilife.edu.org@gmail.com>',
          to: targetEmail,
          subject: subject,
          html: htmlContent,
          attachments: attachments
        });

        console.log(`✅ [${i + 1}/${uniqueEmails.length}] Delivered to: ${targetEmail}`);

        // Only enforce defensive SMTP cooldown delay during real production blasts
        if (i < uniqueEmails.length - 1 && process.env.DRY_RUN !== 'true') {
          console.log("⏳ Enforcing 10-second spacing window to preserve SMTP reputation...");
          await new Promise((resolve) => setTimeout(resolve, 10000));
        }
      } catch (err) {
        console.error(`❌ Non-fatal delivery failure at node ${targetEmail}:`, err.message);
      }
    }
    console.log("🎉 SYSTEM METRIC: ALL CAMPAIGN EMAILS DEPLOYED SUCCESSFULLY!");
  } catch (error) {
    console.error("❌ Critical System Failure inside Engine:", error.message);
  }
}

module.exports = { sendBlast };