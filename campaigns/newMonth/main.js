const fs = require("fs");
const path = require("path");
const { htmlToText } = require("../../emailUtils");

const now = new Date();
const monthName = new Intl.DateTimeFormat("en-US", { month: "long" }).format(now);

const badge = (flag) => {
  const gold = flag === "Reset" || flag === "Improved";
  return `<span style="display:inline-block;font-size:11px;line-height:14px;font-weight:700;padding:5px 12px;border-radius:20px;background:${gold ? "#ffce63" : "#e7eeff"};color:${gold ? "#131a33" : "#2f5ce8"}">${flag}</span>`;
};

const moduleCard = ([emoji, code, title, desc, flag]) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e7eeff;border-radius:18px;margin:0 0 20px"><tr><td style="padding:24px">
  <div style="font-size:30px;line-height:36px;margin:0 0 16px">${emoji}</div>
  <div style="font-size:11px;letter-spacing:1px;color:#7c88b8;margin:0 0 6px">${code}</div>
  <div style="font-size:18px;line-height:25px;font-weight:700;color:#131a33;margin:0 0 8px">${title}</div>
  <div style="font-size:15px;line-height:24px;color:#7c88b8;margin:0 0 18px">${desc}</div>
  ${badge(flag)}
</td></tr></table>`;

const focusRow = ([emoji, title, desc, flag], i) => {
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
  ["⚔️", "GAM 401", "Campus Wars", "Rep your department and faculty — bragging rights are on the line all month.", "Live now"],
  ["🏆", "GAM 402", "Leaderboard Reset", "Every SP and XP counter is back to zero. First place is anyone's this {{MONTH_NAME}}.", "Reset"],
  ["🌐", "NET 210", "Secure Network", "Find peers, study materials, and campus shops faster than ever before.", "Improved"],
];
const focus = [
  ["⚔️", "Campus Wars", "Department vs. department, faculty vs. faculty — pick a side and start earning.", "Live now"],
  ["🏆", "Leaderboard reset", "SP and XP wiped for the new month — climb from zero with everyone else.", "Reset"],
  ["🔥", "Daily streaks", "Open the app today to keep — or start — your streak bonus.", "New"],
  ["👥", "Peer network", "Faster matching with course mates and study groups near you.", "Improved"],
  ["📚", "Study materials", "Search across shared notes and resources loads noticeably faster.", "Improved"],
  ["🛍️", "Campus shops", "Discover nearby student sellers and services in a couple of taps.", "Improved"],
];

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8")
  .replace("{{MODULES}}", modules.map(moduleCard).join(""))
  .replace("{{FOCUS}}", focus.map(focusRow).join(""))
  .replace(/{{MONTH_NAME}}/g, monthName)
  .replace(/{{MONTH_UPPER}}/g, monthName.toUpperCase())
  .replace(/{{YEAR}}/g, String(now.getFullYear()));

module.exports = {
  subject: `Welcome to ${monthName}, {{FIRST_NAME}}! 🚀`,
  html,
  text: htmlToText(html),
  attachments: [],
};