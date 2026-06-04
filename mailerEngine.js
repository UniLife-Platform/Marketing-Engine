const { createClient } = require('@supabase/supabase-js');
const nodemailer = require('nodemailer');
require('dotenv').config();

// (Your Supabase and Nodemailer config goes here...)

async function sendBlast(subject, htmlContent, attachments = []) {
  console.log("🔍 Fetching registered users from Supabase Auth...");

  try {
    const { data: authData, error: authError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (authError) throw authError;

    const uniqueEmails = [...new Set(authData.users.map((u) => u.email))].filter(Boolean);
    console.log(`🚀 Starting blast to ${uniqueEmails.length} students...`);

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
        console.log(`✅ [${i + 1}/${uniqueEmails.length}] Sent to: ${targetEmail}`);
        
        if (i < uniqueEmails.length - 1) await new Promise((r) => setTimeout(r, 10000));
      } catch (err) {
        console.error(`❌ Failed to send to ${targetEmail}:`, err.message);
      }
    }
    console.log("🎉 CAMPAIGN DEPLOYED!");
  } catch (error) {
    console.error("❌ Fatal Error:", error.message);
  }
}

module.exports = { sendBlast };