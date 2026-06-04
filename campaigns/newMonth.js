const path = require('path');
// Dynamic date logic
const now = new Date();
const monthName = new Intl.DateTimeFormat('en-US', { month: 'long' }).format(now);
const currentYear = now.getFullYear();

const subject = `Welcome to ${monthName} from UniLife! 🚀`;

const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=yes">
  <title>Happy New Month from UniLife</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,300;14..32,400;14..32,500;14..32,600;14..32,700;14..32,800&display=swap');
    body, table, td, p, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; -ms-interpolation-mode: bicubic; }
    body { margin: 0; padding: 0; background-color: #fafafa; font-family: 'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif; }
    @media only screen and (max-width: 600px) {
      .container { width: 100% !important; }
      .inner-padding { padding-left: 24px !important; padding-right: 24px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background: #fafafa; font-family: 'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif;">
  <div style="background: #fafafa; padding: 60px 20px;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" align="center" style="max-width: 640px; margin: 0 auto; background: #ffffff; border-radius: 48px; box-shadow: 0 30px 60px -20px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.02); overflow: hidden;">
      
      <!-- HERO SECTION -->
      <tr>
        <td style="padding: 60px 48px 40px 48px; text-align: center; background: #ffffff;">
          <div style="margin-bottom: 24px;">
            <img src="https://unilife.com.ng/app_icon.png" alt="UniLife" width="80" style="border-radius: 22px; box-shadow: 0 15px 30px -8px rgba(0,0,0,0.15);">
          </div>
          <div style="display: inline-block; background: #f0f4ff; border-radius: 40px; padding: 4px 12px; margin-bottom: 24px;">
            <span style="font-size: 12px; font-weight: 600; letter-spacing: 0.5px; color: #003A9B;">✦ HAPPY NEW MONTH ✦</span>
          </div>
          <!-- DYNAMIC MONTH INSERTED HERE -->
          <h1 style="font-size: 52px; font-weight: 800; letter-spacing: -2px; color: #0a0c12; margin: 0 0 16px 0; line-height: 1.1;">Welcome to ${monthName}.<br>Let's make it count.</h1>
          <p style="font-size: 18px; line-height: 1.5; color: #5a6a7a; margin: 0 auto; max-width: 440px;">The student-built ecosystem is ready for another month of growth. Let's crush those academic and community goals together.</p>
        </td>
      </tr>

      <tr>
        <td style="padding: 0 48px;">
          <div style="height: 1px; background: linear-gradient(90deg, transparent, #e2e8f0, #e2e8f0, transparent);"></div>
        </td>
      </tr>

      <!-- FEATURE QUICK LINKS -->
      <tr>
        <td style="padding: 48px 48px 32px 48px; background: #ffffff;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td width="33%" style="text-align: center;">
                <div style="font-size: 24px; margin-bottom: 8px;">🛍️</div>
                <p style="font-size: 12px; font-weight: 700; color: #0a0c12; margin: 0;">Shop</p>
              </td>
              <td width="33%" style="text-align: center;">
                <div style="font-size: 24px; margin-bottom: 8px;">📚</div>
                <p style="font-size: 12px; font-weight: 700; color: #0a0c12; margin: 0;">Study</p>
              </td>
              <td width="33%" style="text-align: center;">
                <div style="font-size: 24px; margin-bottom: 8px;">📱</div>
                <p style="font-size: 12px; font-weight: 700; color: #0a0c12; margin: 0;">Feed</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>

      <!-- CTA -->
      <tr>
        <td style="padding: 24px 48px 56px 48px; text-align: center; background: #ffffff;">
          <a href="https://unilife.com.ng" style="display: inline-block; background: #0a0c12; color: #ffffff; font-size: 18px; font-weight: 600; text-decoration: none; padding: 18px 44px; border-radius: 60px; letter-spacing: -0.2px; box-shadow: 0 10px 20px -8px rgba(0,0,0,0.2); transition: all 0.2s ease;">Open UniLife →</a>
        </td>
      </tr>

      <!-- FOOTER -->
      <tr>
        <td style="background: #fafafa; padding: 32px 48px; text-align: center; border-top: 1px solid #edf2f7;">
          <!-- DYNAMIC YEAR INSERTED HERE -->
          <p style="margin: 0 0 8px 0; font-size: 12px; color: #94a3b8;">© ${currentYear} UniLife — built by students, for students</p>
          <p style="margin: 0; font-size: 11px; color: #b9c3d4;">You're receiving this because you have an account in UniLife <a href="#" style="color: #003A9B; text-decoration: none;">Unsubscribe</a></p>
        </td>
      </tr>
      
    </table>
  </div>
</body>
</html>
`;

const attachments = [];

module.exports = { subject, html, attachments };