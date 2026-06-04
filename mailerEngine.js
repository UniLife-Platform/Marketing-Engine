const { createClient } = require('@supabase/supabase-js');
const nodemailer = require('nodemailer');
require('dotenv').config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const { data: authData, error: authError } = await supabase.auth.admin.listUsers({
  page: 1,
  perPage: 1000,
});

async function sendBlast(subject, htmlContent, attachments = []) {
  console.log("🔍 Fetching registered users from Supabase Auth...");

  try {
    const { data: authData, error: authError } = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });

    if (authError) throw authError;

    const authEmails = authData.users.map((user) => user.email);
    const uniqueEmails = [...new Set(authEmails)].filter(Boolean);

    console.log(`👤 Found ${uniqueEmails.length} unique registered users.`);

    if (uniqueEmails.length === 0) {
      console.log("⚠️ No recipients found. Aborting.");
      return;
    }

    console.log(`🚀 Executing broadcast delivery to ${uniqueEmails.length} users...`);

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

        if (i < uniqueEmails.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 10000)); // 10-second defensive safety window
        }
      } catch (err) {
        console.error(`❌ Non-fatal delivery failure at ${targetEmail}:`, err.message);
      }
    }
    console.log("🎉 SYSTEM METRIC: ALL CAMPAIGN EMAILS DEPLOYED!");
  } catch (error) {
    console.error("❌ Critical Failure fetching records:", error.message);
  }
}

module.exports = { sendBlast };