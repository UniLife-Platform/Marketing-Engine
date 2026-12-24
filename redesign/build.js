// Builds every campaign email. Edit the text here, not in campaigns/*/index.html.
// Small cards with live text, one button and no images, so they read like a
// personal message rather than a flyer.
// node redesign/build.js writes campaigns/<name>/index.html, and
// redesign/all-templates.png (every design in one image; needs Playwright).
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = "#0F1B3D", MUTE = "#55607D";
const T = `role="presentation" cellpadding="0" cellspacing="0" border="0"`;

const p = (t) => `<p style="margin:0 0 16px;font-size:16px;line-height:26px;color:${INK}">${t}</p>`;
const list = (items) => items.map(([a, b]) => p(`<strong>${a}.</strong> ${b}`)).join("\n");

// page: background, panel: headline block, on: text on it, bars: four stripes, btn: button
const themes = {
  green: { page: "#E9F1EC", panel: "#0F4A3A", on: "#FFFFFF", bars: ["#F2B632", "#EE5B45", "#7FC79A", "#F4EBD6"], btn: "#0F4A3A" },
  indigo: { page: "#ECEAFA", panel: "#2A1E86", on: "#FFFFFF", bars: ["#FF8A66", "#FFC94D", "#8FD3FF", "#FFFFFF"], btn: "#2A1E86" },
  sky: { page: "#EAF5FF", panel: "#BCE1FF", on: INK, bars: ["#F0533A", "#FFFFFF", "#2F5CE8", INK], btn: INK },
  blue: { page: "#EBF0FE", panel: "#2F5CE8", on: "#FFFFFF", bars: ["#FFC94D", "#FF8A66", "#8FD3FF", "#FFFFFF"], btn: "#2F5CE8" },
  sun: { page: "#FFF6DD", panel: "#FFC531", on: INK, bars: ["#F56B3A", "#FFF7E3", "#FF9330", INK], btn: INK },
  lilac: { page: "#F3F0FF", panel: "#DCD5FF", on: INK, bars: ["#2A1E86", "#FF8562", "#FFFFFF", "#2F5CE8"], btn: INK },
  coral: { page: "#FFF0EA", panel: "#FF8562", on: INK, bars: [INK, "#FFF7E3", "#2F5CE8", "#FFC94D"], btn: INK },
  quiet: { page: "#F3F4F7", panel: "#FFFFFF", on: INK },
};

const TEAM = p("The UniLife team");
const WEB = "https://unilife.com.ng";
const emails = {
  christmas: { label: "Christmas", theme: "green", heading: "Merry Christmas, {{FIRST_NAME}}.",
    body: p("Close the study hub and put the notebooks down. You worked hard this semester, and the break is yours.") + p("Whether you're travelling home to family, out with friends, or sleeping off your exams, we wish you peace, real rest and very good food.") + TEAM,
    button: ["See what's on around campus", WEB] },
  newYear: { label: "New Year", theme: "indigo", heading: "Happy New Year, {{FIRST_NAME}}.",
    body: p("I hope {{YEAR}} goes well for you, in your studies and outside them.") + p("If you have a goal for this semester, a good place to start is updating your timetable and academic tracker.") + p("I'd also like to hear from you. What's one thing you want to get done this year? Just reply to this email and tell me.") + p("Harrison from UniLife"),
    button: ["Open UniLife", WEB] },
  newMonth: { label: "New month", theme: "sky", heading: "It's {{MONTH_NAME}}. Everyone is back on zero.",
    body: p("Happy new month, {{FIRST_NAME}}. The leaderboard has been wiped, so first place is open.") + list([["Campus Wars", "Department against department, faculty against faculty."], ["Leaderboard", "SP and XP are reset. Climb from zero with everyone else."], ["Daily streaks", "Open the app today to keep yours, or start one."]]) + TEAM,
    button: ["Start your streak", "https://unilife.com.ng/app"] },
  monday: { label: "Monday", theme: "blue", heading: "{{FIRST_NAME}}, come and build this with us.",
    body: p("UniLife is made by students, and there are two ways in.") + list([["Campus Ambassador", "Bring your class on board. You get a monthly data stipend, merch and mentorship."], ["Team Member", "Work on the live product with a student-led team."]]) + p("You don't have to code. We need design, writing, social media, video and community people too.") + TEAM,
    button: ["See the roles", "https://www.unilife.com.ng/join"] },
  happySunday: { label: "Sunday", theme: "sun", heading: "Happy Sunday, {{FIRST_NAME}}.",
    body: p("Here's what's happening on campus before Monday.") + list([["Play Store", "UniLife is on it now, so updates arrive on their own."], ["Campus Wars", "A few departments are neck and neck. Check where yours sits."], ["Marketplace", "New sellers and listings went up over the weekend."]]) + TEAM,
    button: ["Open UniLife", "https://www.unilife.com.ng/download"] },
  examPrep: { label: "Exam prep", theme: "lilac", heading: "Exams are close. Start tonight.",
    body: p("Hi {{FIRST_NAME}}, here are two things on UniLife that can help.") + list([["Library", "Past questions, lecture notes and textbook summaries. No more begging course mates."], ["Study Hub", "Make your own flashcards, or take a practice quiz before the real thing."]]) + p("Good luck. We're rooting for you.") + TEAM,
    button: ["Start studying", WEB] },
  update: { label: "App update", theme: "coral", heading: "Dark mode is here. So are eight other things.",
    body: p("You asked in the group chats, {{FIRST_NAME}}. It's all in version 1.0.1.") + list([["New", "Study Assistant, Marketplace v2 and dark mode on every screen."], ["Improved", "A 3&times; faster feed on slow connections, notifications grouped by priority, and weekly leaderboards."], ["Fixed", "Duplicate group messages, PDF crashes, and photo uploads on some Android phones."]]) + TEAM,
    button: ["Update the app", "https://www.unilife.com.ng/download"] },
  oouCondolence: { label: "Condolence", theme: "quiet", heading: "Our hearts are with the OOU community.",
    body: ["Hi {{FIRST_NAME}},", "Today has been a heavy day for our community. We are deeply saddened by the loss of a 200-level student in an incident involving an OOU bus. No words are enough for a loss like this. Our thoughts are with his family, his friends, and everyone at OOU who is grieving tonight. May God comfort those who loved him.", "We also know today was exhausting for so many of you. Many had to walk long distances in the rain just to get home. We're sorry for what you went through, because no one should have to struggle like that.", "If you're travelling in the coming days, please put your safety above every rush:", "1. No class, exam or appointment is worth risking your life for. If a bus looks overcrowded or unsafe, step back and wait for the next one.", "2. If you're seated near the door, make sure it is fully closed and secured before the vehicle moves.", "3. Look out for one another, and speak up if something doesn't look safe.", "Please take care of yourselves tonight, and check in on your friends and roommates. If you're struggling with what happened, reach out to someone you trust.", "With heartfelt condolences,<br><strong>The UniLife Team</strong>"].map(p).join("\n") },
};

function render({ label, theme, heading, body, button }) {
  const c = themes[theme];
  const bars = c.bars ? `<table ${T} style="margin:22px 0 0"><tr>${c.bars.map((b) => `<td width="34" height="6" bgcolor="${b}" style="background:${b};border-radius:3px;font-size:0;line-height:0">&nbsp;</td><td width="6" style="font-size:0;line-height:0">&nbsp;</td>`).join("")}</tr></table>` : "";
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${label}</title></head>
<body style="margin:0;padding:0;background:${c.page}">
<table ${T} width="100%" bgcolor="${c.page}" style="background:${c.page}"><tr><td align="center" style="padding:24px 12px">
<table ${T} width="100%" bgcolor="#ffffff" style="max-width:520px;background:#ffffff;border-radius:24px;font-family:${FONT}">
<tr><td align="left" bgcolor="${c.panel}" style="background:${c.panel};border-radius:24px${c.bars ? "" : " 24px 0 0"};padding:${c.bars ? "28px 28px 30px" : "32px 28px 0"};color:${c.on}">
<p style="margin:0 0 24px;font-size:19px;line-height:24px;font-weight:800;letter-spacing:-.3px;color:${c.on}">UniLife</p>
<h1 style="margin:0;font-size:${c.bars ? "31px;line-height:36px" : "26px;line-height:32px"};font-weight:800;letter-spacing:-.7px;color:${c.on}">${heading}</h1>
${bars}
</td></tr>
<tr><td align="left" style="padding:${c.bars ? "28px" : "20px"} 28px 30px">
${body}
${button ? `<table ${T} style="margin:12px 0 0"><tr><td bgcolor="${c.btn}" style="background:${c.btn};border-radius:999px"><a href="${button[1]}" style="display:inline-block;padding:14px 26px;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none">${button[0]}</a></td></tr></table>` : ""}
<p style="margin:30px 0 0;padding:18px 0 0;border-top:1px solid #E3E7F1;font-size:13px;line-height:20px;color:${MUTE}">You're getting this because you have a UniLife account. <a href="#" style="color:${MUTE}">Unsubscribe</a></p>
</td></tr></table>
</td></tr></table>
</body>
</html>
`;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 544, height: 400 }, deviceScaleFactor: 2 });
  const shots = {};
  for (const [name, email] of Object.entries(emails)) {
    const html = render(email);
    fs.writeFileSync(path.join(ROOT, "campaigns", name, "index.html"), html);
    const view = html.replace(/{{FIRST_NAME}}/g, "Ada").replace(/{{MONTH_NAME}}/g, "February").replace(/{{YEAR}}/g, "2027");
    await page.setViewportSize({ width: 360, height: 400 });
    await page.setContent(view);
    if (await page.evaluate(() => document.documentElement.scrollWidth > 360)) console.log(`${name}: too wide on mobile`);
    await page.setViewportSize({ width: 544, height: 400 });
    shots[name] = `data:image/png;base64,${(await page.screenshot({ fullPage: true })).toString("base64")}`;
  }
  const columns = [["christmas", "monday", "oouCondolence"], ["newYear", "happySunday", "update"], ["newMonth", "examPrep"]];
  await page.setViewportSize({ width: 1620, height: 900 });
  await page.setContent(`<body style="margin:0;background:#fff;color:${INK};padding:50px 50px 20px;font-family:${FONT}">
    <div style="font-size:42px;font-weight:800;letter-spacing:-1px;margin-bottom:36px">UniLife emails</div>
    <div style="display:flex;gap:40px;align-items:flex-start">${columns.map((c) => `<div style="width:480px">${c.map((n) => `<div style="font-size:20px;font-weight:700;margin:0 0 10px">${emails[n].label}</div><img src="${shots[n]}" style="display:block;width:480px;border-radius:12px;margin:0 0 36px">`).join("")}</div>`).join("")}</div>`);
  await page.screenshot({ path: path.join(__dirname, "all-templates.png"), fullPage: true });
  await browser.close();
})();
