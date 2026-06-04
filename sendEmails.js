require("@dotenvx/dotenvx").config();
const nodemailer = require("nodemailer");
const { createClient } = require("@supabase/supabase-js");

// ==========================================
// 1. INITIALIZE SUPABASE
// ==========================================
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY // Use Service Role Key to bypass RLS policies
);

// ==========================================
// 2. AUTHENTICATE NODEMAILER
// ==========================================
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// ==========================================
// 3. THE PREMIUM "HAPPY NEW MONTH" TEMPLATE
// ==========================================
const emailHTML = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=yes">
  <title>Crush your exams with UniLife</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,300;14..32,400;14..32,500;14..32,600;14..32,700;14..32,800&display=swap');
    .ExternalClass, .ReadMsgBody { width: 100%; background-color: #fafafa; }
    body, table, td, p, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; -ms-interpolation-mode: bicubic; }
    body { margin: 0; padding: 0; background-color: #fafafa; font-family: 'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif; }
    @media only screen and (max-width: 600px) {
      .container { width: 100% !important; }
      .inner-padding { padding-left: 24px !important; padding-right: 24px !important; }
      .hero-title { font-size: 38px !important; line-height: 1.2 !important; }
      .btn { display: block !important; width: 100% !important; text-align: center !important; }
      .flex-card { display: block !important; text-align: center !important; }
      .screenshot-container td { display: block; width: 100% !important; padding: 0 0 20px 0 !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background: #fafafa; font-family: 'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif;">
  <div style="background: #fafafa; padding: 60px 20px;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" align="center" style="max-width: 640px; margin: 0 auto; background: #ffffff; border-radius: 48px; box-shadow: 0 30px 60px -20px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.02); overflow: hidden;">
      
      <!-- HERO SECTION WITH LOGO -->
      <tr>
        <td style="padding: 60px 48px 32px 48px; text-align: center; background: #ffffff;">
          <div style="margin-bottom: 24px;">
            <img src="https://unilife.com.ng/app_icon.png" alt="UniLife" width="80" style="border-radius: 22px; box-shadow: 0 15px 30px -8px rgba(0,0,0,0.15);">
          </div>
          <div style="display: inline-block; background: #f0f4ff; border-radius: 40px; padding: 4px 12px; margin-bottom: 24px;">
            <span style="font-size: 12px; font-weight: 600; letter-spacing: 0.5px; color: #003A9B;">✦ EXAM SURVIVAL KIT ✦</span>
          </div>
          <h1 style="font-size: 52px; font-weight: 800; letter-spacing: -2px; color: #0a0c12; margin: 0 0 16px 0; line-height: 1.1;">Exam season is here.<br>Let's crush it together.</h1>
          <p style="font-size: 18px; line-height: 1.5; color: #5a6a7a; margin: 0 auto; max-width: 440px;">Stop stressing and start studying smarter. UniLife has the ultimate digital tools built by students, for students, to help you ace this semester.</p>
        </td>
      </tr>

<!-- APP SCREENSHOT SHOWCASE -->
<tr>
  <td style="padding: 0 48px 32px 48px; background: #ffffff;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" class="screenshot-container">
      <tr>
        <td width="48%" style="padding-right: 2%; text-align: center;">
          <!-- Notice the cid:studyhub -->
          <img src="cid:studyhub" alt="Study Hub Flashcards" width="100%" style="border-radius: 24px; border: 1px solid #edf2f7; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05);">
        </td>
        <td width="48%" style="padding-left: 2%; text-align: center;">
          <!-- Notice the cid:library -->
          <img src="cid:library" alt="Library Past Questions" width="100%" style="border-radius: 24px; border: 1px solid #edf2f7; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05);">
        </td>
      </tr>
    </table>
  </td>
</tr>

      <tr>
        <td style="padding: 0 48px;">
          <div style="height: 1px; background: linear-gradient(90deg, transparent, #e2e8f0, #e2e8f0, transparent);"></div>
        </td>
      </tr>

      <!-- FEATURES SECTION -->
      <tr>
        <td style="padding: 48px 48px 24px 48px; background: #ffffff;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td style="padding-bottom: 32px;">
                <p style="font-size: 28px; font-weight: 700; color: #0a0c12; margin: 0 0 8px 0; letter-spacing: -0.5px;">Everything you need to pass.</p>
                <p style="font-size: 16px; color: #6b7a8a; margin: 0;">Smart study tools. One platform.</p>
              </td>
            </tr>
            <tr>
              <td width="100%" style="padding-right: 16px; vertical-align: top;">
                
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 24px;">
                  <tr>
                    <td style="background: #f8fafd; border-radius: 28px; padding: 24px; border: 1px solid #edf2f7;">
                      <div style="background: #003A9B; width: 48px; height: 48px; border-radius: 20px; text-align: center; line-height: 48px; font-size: 24px; margin-bottom: 20px;">📚</div>
                      <h3 style="font-size: 20px; font-weight: 700; color: #0f172a; margin: 0 0 8px 0;">The e-Library</h3>
                      <p style="font-size: 14px; line-height: 1.5; color: #5a6874; margin: 0;">Get instant access to past questions, lecture notes, and textbook summaries. No more begging coursemates for materials.</p>
                    </td>
                  </tr>
                </table>

                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 24px;">
                  <tr>
                    <td style="background: #f8fafd; border-radius: 28px; padding: 24px; border: 1px solid #edf2f7;">
                      <div style="background: #9c27b0; width: 48px; height: 48px; border-radius: 20px; text-align: center; line-height: 48px; font-size: 24px; margin-bottom: 20px;">🧠</div>
                      <h3 style="font-size: 20px; font-weight: 700; color: #0f172a; margin: 0 0 8px 0;">Flashcards & Quizzes</h3>
                      <p style="font-size: 14px; line-height: 1.5; color: #5a6874; margin: 0;">Test your knowledge before the actual exam. Create custom flashcards or take practice quizzes to lock in what you've learned.</p>
                    </td>
                  </tr>
                </table>

              </td>
            </tr>
          </table>
        </td>
      </tr>

      <!-- CTA -->
      <tr>
        <td style="padding: 24px 48px 56px 48px; text-align: center; background: #ffffff;">
          <a href="https://unilife.com.ng" style="display: inline-block; background: #0a0c12; color: #ffffff; font-size: 18px; font-weight: 600; text-decoration: none; padding: 18px 44px; border-radius: 60px; letter-spacing: -0.2px; box-shadow: 0 10px 20px -8px rgba(0,0,0,0.2); transition: all 0.2s ease;">Start Studying Now →</a>
          <p style="margin: 28px 0 0 0; font-size: 14px; color: #8a99aa;">⏳ Don't wait until the night before.</p>
          <p style="margin: 16px 0 0 0; font-size: 13px; color: #a0aec0;">Join <strong style="color: #0a0c12;">300+</strong> students already using UniLife to crush their exams.</p>
        </td>
      </tr>

      <!-- FOOTER -->
      <tr>
        <td style="background: #fafafa; padding: 32px 48px; text-align: center; border-top: 1px solid #edf2f7;">
          <p style="margin: 0 0 8px 0; font-size: 12px; color: #94a3b8;">© 2026 UniLife — built by students, for students</p>
          <p style="margin: 0; font-size: 11px; color: #b9c3d4;">You're receiving this because you have an account in UniLife <a href="#" style="color: #003A9B; text-decoration: none;">Unsubscribe</a></p>
        </td>
      </tr>
      
    </table>
  </div>
</body>
</html>
`;

// ==========================================
// 4. THE EXECUTION ENGINE (Auth Users Only)
// ==========================================
async function sendLaunchEmails() {
  console.log("🔍 Fetching registered users from Supabase Auth...");

  try {
    // Fetch registered users from Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });

    if (authError) throw authError;

    // Extract emails and remove any duplicates or nulls
    const authEmails = authData.users.map((user) => user.email);
    const uniqueEmails = 
    [...new Set(authEmails)].filter(Boolean);
    // ["crimsonnyxasura@gmail.com"];

    console.log(`👤 Found ${uniqueEmails.length} unique registered users.`);

    if (uniqueEmails.length === 0) {
      console.log("⚠️ No emails found. Aborting.");
      return;
    }

    console.log(`🚀 Starting UniLife Exam Prep email blast to ${uniqueEmails.length} students...`);

    // Send the emails
    for (let i = 171; i < uniqueEmails.length; i++) {
      const targetEmail = uniqueEmails[i];

      try {
  await transporter.sendMail({
    from: '"UniLife Campus" <unilife.edu.org@gmail.com>',
    to: targetEmail,
    subject: "Crush your exams with UniLife 📚",
    html: emailHTML,
    attachments: [
      {
        filename: 'study.jpeg',
        path: './study.jpeg', // Path to the file in your VS Code folder
        cid: 'studyhub' // matches cid:studyhub in the HTML
      },
      {
        filename: 'library.jpg',
        path: './library.jpg', // Path to the file in your VS Code folder
        cid: 'library' // matches cid:library in the HTML
      }
    ]
  });

        console.log(`✅ [${i + 1}/${uniqueEmails.length}] Sent successfully to: ${targetEmail}`);

        // Pause for 10 seconds before sending the next one
        if (i < uniqueEmails.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 10000));
        }
      } catch (err) {
        console.error(`❌ Failed to send to ${targetEmail}:`, err.message);
      }
    }

    console.log("🎉 ALL EXAM PREP EMAILS DEPLOYED!");

  } catch (error) {
    console.error("❌ Fatal Error fetching emails from Supabase:", error.message);
  }
}

// Fire the cannons
sendLaunchEmails();