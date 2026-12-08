const fs = require("fs");
const path = require("path");
const { htmlToText } = require("../../emailUtils");

const colors = { New: ["#e7eeff", "#2f5ce8"], Improved: ["#fff3dc", "#131a33"], Fix: ["#f6f8fe", "#7c88b8"] };
const badge = (flag) =>
  `<span style="display:inline-block;font-size:11px;line-height:14px;font-weight:700;padding:5px 12px;border-radius:20px;background:${colors[flag][0]};color:${colors[flag][1]}">${flag}</span>`;

const moduleCard = ([emoji, title, desc, flag, code]) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e7eeff;border-radius:18px;margin:0 0 20px"><tr><td style="padding:24px">
  <div style="font-size:30px;line-height:36px;margin:0 0 16px">${emoji}</div>
  <div style="font-size:11px;letter-spacing:1px;color:#7c88b8;margin:0 0 6px">${code}</div>
  <div style="font-size:18px;line-height:25px;font-weight:700;color:#131a33;margin:0 0 8px">${title}</div>
  <div style="font-size:15px;line-height:24px;color:#7c88b8;margin:0 0 18px">${desc}</div>
  ${badge(flag)}
</td></tr></table>`;

const logRow = ([emoji, title, desc, flag], i) => {
  const line = i ? "border-top:1px solid #e7eeff;" : "";
  return `<tr>
  <td width="32" valign="top" style="${line}padding:22px 0 22px 20px;font-size:22px;line-height:28px">${emoji}</td>
  <td valign="top" style="${line}padding:22px 20px 22px 14px">
    <div style="font-size:16px;line-height:23px;font-weight:700;color:#131a33">${title}</div>
    <div style="font-size:14px;line-height:22px;color:#7c88b8;margin:4px 0 12px">${desc}</div>
    ${badge(flag)}
  </td></tr>`;
};

const modules = [
  ["🤖", "Study Assistant", "Chat with your notes. Instant explanations, practice questions.", "New", "AI 301"],
  ["🛒", "Marketplace v2", "Filters, seller ratings, and a saved items list.", "New", "MKT 202"],
  ["🌙", "Dark Mode", "Full dark mode, every screen. Toggle it in your profile.", "New", "SYS 110"],
  ["🏆", "SP Leaderboards", "Weekly resets, streak bonuses, department boards.", "Improved", "GAM 401"],
];
const log = [
  ["🤖", "Study Assistant", "Upload notes, get instant answers and summaries.", "New"],
  ["🛒", "Marketplace v2", "Seller ratings, saved items, category filters.", "New"],
  ["🌙", "Dark mode", "System-aware, toggleable from your profile.", "New"],
  ["⚡", "Feed", "Loads 3× faster on slow connections.", "Improved"],
  ["🔔", "Notifications", "Grouped by priority, no more spam.", "Improved"],
  ["🏆", "Leaderboards", "Weekly resets, streak bonuses, department boards.", "Improved"],
  ["💬", "Group chat", "Fixed message duplication on slow networks.", "Fix"],
  ["📚", "Study Hub", "PDF viewer no longer crashes on large files.", "Fix"],
  ["🧑", "Profile photos", "Upload failing on some Android devices, fixed.", "Fix"],
];

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8")
  .replace("{{MODULES}}", modules.map(moduleCard).join(""))
  .replace("{{LOG}}", log.map(logRow).join(""));

module.exports = {
  subject: `{{FIRST_NAME}}, here's what's new on UniLife ✨`,
  html,
  text: htmlToText(html),
  attachments: [],
};