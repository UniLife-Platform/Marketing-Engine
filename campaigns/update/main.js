const fs = require("fs");
const path = require("path");
const { htmlToText, getLogoAttachment } = require("../../emailUtils");

const colors = { New: ["#e7eeff", "#2f5ce8"], Improved: ["#fff3dc", "#131a33"], Fix: ["#f6f8fe", "#7c88b8"] };
const card = ([icon, title, desc, flag, code]) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #e7eeff;border-radius:14px;margin:0 0 12px"><tr>
<td width="44" valign="top" style="padding:16px 0 16px 16px"><img src="cid:icon-${icon}" width="24" height="24" alt="" style="display:block;padding:10px;background:#e7eeff;border-radius:12px"></td>
<td valign="top" style="padding:16px">${code ? `<div style="font-size:11px;color:#7c88b8">${code}</div>` : ""}
<div style="font-size:16px;font-weight:700;color:#131a33">${title}</div>
<div style="font-size:14px;line-height:21px;color:#7c88b8;margin:4px 0 10px">${desc}</div>
<span style="font-size:11px;font-weight:700;padding:4px 10px;border-radius:20px;background:${colors[flag][0]};color:${colors[flag][1]}">${flag}</span></td></tr></table>`;

const modules = [
  ["bot", "Study Assistant", "Chat with your notes. Instant explanations, practice questions.", "New", "AI 301"],
  ["cart", "Marketplace v2", "Filters, seller ratings, and a saved items list.", "New", "MKT 202"],
  ["moon", "Dark Mode", "Full dark mode, every screen. Toggle it in your profile.", "New", "SYS 110"],
  ["trophy", "SP Leaderboards", "Weekly resets, streak bonuses, department boards.", "Improved", "GAM 401"],
];
const log = [
  ["bot", "Study Assistant", "Upload notes, get instant answers and summaries.", "New"],
  ["cart", "Marketplace v2", "Seller ratings, saved items, category filters.", "New"],
  ["moon", "Dark mode", "System-aware, toggleable from your profile.", "New"],
  ["zap", "Feed", "Loads 3× faster on slow connections.", "Improved"],
  ["bell", "Notifications", "Grouped by priority, no more spam.", "Improved"],
  ["trophy", "Leaderboards", "Weekly resets, streak bonuses, department boards.", "Improved"],
  ["chat", "Group chat", "Fixed message duplication on slow networks.", "Fix"],
  ["book", "Study Hub", "PDF viewer no longer crashes on large files.", "Fix"],
  ["user", "Profile photos", "Upload failing on some Android devices, fixed.", "Fix"],
];

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8")
  .replace("{{MODULES}}", modules.map(card).join(""))
  .replace("{{LOG}}", log.map(card).join(""));

const attachments = ["bot", "cart", "moon", "trophy", "zap", "bell", "chat", "book", "user"]
  .map((n) => getLogoAttachment(`icons/${n}.png`, `icon-${n}`))
  .filter(Boolean);

module.exports = {
  subject: `{{FIRST_NAME}}, here's what's new on UniLife ✨`,
  html,
  text: htmlToText(html),
  attachments,
};