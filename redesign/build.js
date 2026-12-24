// Builds the campaign emails. Edit the text here, not in campaigns/*/index.html.
// Needs Playwright. node redesign/build.js writes:
//   campaigns/<name>/index.html   the live templates
//   public/images/email/*.png     their artwork
//   redesign/html/*.html          designs not live yet (see DRAFTS)
//   redesign/all-templates.png    every design in one image
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
// oouChallenge still says applications close October 4.
const DRAFTS = ["oouChallenge"];
const ART_DIR = path.join(ROOT, "public", "images", "email");
const INK = "#0F1B3D", MUTE = "#55607D", LINE = "#E3E7F1", BLUE = "#2F5CE8";
const HEAD = "'Bricolage Grotesque','Helvetica Neue',Helvetica,Arial,sans-serif";
const BODY = "Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";
const data = (f) => `data:image/${/png$/.test(f) ? "png" : "jpeg"};base64,${fs.readFileSync(path.join(ROOT, f)).toString("base64")}`;

// ---------- artwork, drawn from the stripes and arrow in the UniLife logo ----------
const chev = (x, y, w, h, c, s = 16) =>
  `<path d="M${x - w} ${y + h}Q${x - w * 0.42} ${y + h * 0.42} ${x} ${y}Q${x + w * 0.42} ${y + h * 0.42} ${x + w} ${y + h}" fill="none" stroke="${c}" stroke-width="${s}"/>`;
const line = (d, c, s = 16) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${s}"/>`;
const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const range = (n) => [...Array(n).keys()];

const art = {
  christmas: ["#0F4A3A", 400, () => {
    const widths = [48, 80, 112, 144, 176, 208];
    const tones = ["#F4EBD6", "#BFE3C8", "#7FC79A", "#F4EBD6", "#BFE3C8", "#7FC79A"];
    return [-26, 0, 26].map((o) => line(`M${300 + o} 300V400`, "#F4EBD6", 14)).join("") +
      `<path d="M250 296H350V340H250Z" fill="#0F4A3A"/>` +
      [-26, 0, 26].map((o) => line(`M${300 + o} 322V400`, "#F4EBD6", 14)).join("") +
      widths.map((w, i) => chev(300, 58 + i * 38, w, 30 + i * 8, tones[i], 17)).join("") +
      widths.map((w, i) => { const y = 58 + i * 38 + 30 + i * 8 + 8; const c = i % 2 ? "#F2B632" : "#EE5B45"; return dot(300 - w, y, 11, c) + dot(300 + w, y, 11, i % 2 ? "#EE5B45" : "#F2B632"); }).join("") +
      dot(300, 34, 15, "#F2B632");
  }],
  newYear: ["#2A1E86", 370, () =>
    range(4).map((i) => { const r = 88 + i * 27; return line(`M0 ${175 + r}H330A${r} ${r} 0 0 0 ${330 + r} 175V${[120, 96, 96, 120][i]}`, ["#FF8A66", "#FFC94D", "#8FD3FF", "#FFFFFF"][i], 17); }).join("") +
    chev(458.5, 18, 100, 78, "#FFFFFF", 17) + chev(458.5, 52, 62, 46, "#8FD3FF", 17)],
  newMonth: ["#BCE1FF", 290, () => range(28).map((i) => {
    const x = 72 + (i % 7) * 76, y = 40 + Math.floor(i / 7) * 68;
    return i ? `<circle cx="${x}" cy="${y}" r="22" fill="none" stroke="${INK}" stroke-width="3" opacity=".28"/>` : dot(x, y, 29, "#F0533A") + chev(x, y - 13, 14, 12, "#fff", 5) + line(`M${x} ${y - 10}V${y + 15}`, "#fff", 5);
  }).join("")],
  monday: [BLUE, 330, () => {
    const S = 82, X = 54, C = ["#FFC94D", "#FFFFFF", "#8FD3FF", "#0F1B3D", "#FF8A66"];
    const cell = (cx, cy, k, a, b) => {
      const x = X + cx * S, y = 330 - (cy + 1) * S, sq = `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${a}"/>`;
      return sq + [
        "", `<path d="M${x} ${y + S}A${S} ${S} 0 0 1 ${x + S} ${y}V${y + S}Z" fill="${b}"/>`,
        dot(x + S / 2, y + S / 2, 26, b),
        [18, 40, 62].map((r) => line(`M${x} ${y + S - r}A${r} ${r} 0 0 1 ${x + r} ${y + S}`, b, 11)).join(""),
        chev(x + S / 2, y + 16, 28, 22, b, 11) + chev(x + S / 2, y + 38, 28, 22, b, 11),
      ][k];
    };
    const g = [[0, 0, 1, 0, 1], [1, 0, 3, 4, 3], [1, 1, 2, 1, 0], [2, 0, 1, 2, 3], [2, 1, 3, 0, 3], [3, 0, 2, 4, 1], [3, 1, 1, 1, 4], [3, 2, 1, 2, 3], [4, 0, 3, 2, 3], [4, 1, 4, 3, 0], [4, 2, 2, 4, 3], [5, 0, 1, 1, 0], [5, 1, 2, 2, 1], [5, 2, 3, 0, 4]];
    return g.map(([x, y, k, a, b]) => cell(x, y, k, C[a], C[b])).join("") + chev(X + 5.5 * S, 14, 41, 32, "#fff", 13) + chev(X + 5.5 * S, 42, 41, 32, "#fff", 13);
  }],
  happySunday: ["#FFC531", 300, () => [[285, "#FFB01F"], [240, "#FF9330"], [195, "#FFE3A1"], [150, "#F56B3A"], [105, "#FFC531"], [62, "#FFF7E3"]].map(([r, c]) => dot(300, 300, r, c)).join("")],
  oouChallenge: ["#0C1A4B", 350, () =>
    [[70, "#5FD39A"], [223, "#FFC94D"], [377, "#8FD3FF"], [530, "#FF8A66"]].map(([x, c], i) => {
      const e = 300 + (i - 1.5) * 25; return line(`M${x} 318C${x} 190 ${e} 235 ${e} ${i % 3 ? 78 : 100}`, c, 15) + dot(x, 318, 22, c) + dot(x, 318, 8, "#0C1A4B");
    }).join("") + chev(300, 14, 92, 72, "#fff", 15) + chev(300, 44, 56, 42, "#fff", 15)],
  update: ["#FF8562", 270, () =>
    `<rect x="70" y="35" width="460" height="200" rx="100" fill="${INK}"/><clipPath id="p"><rect x="70" y="35" width="460" height="200" rx="100"/></clipPath><g clip-path="url(#p)">` +
    [[75, "#2F5CE8"], [105, "#8FD3FF"], [135, "#FFFFFF"], [165, "#8FD3FF"], [195, "#2F5CE8"]].map(([y, c], i) => line(`M${[190, 130, 90, 130, 190][i]} ${y}H430`, c, 14)).join("") + `</g>` + dot(430, 135, 80, "#FFF7E3")],
  examPrep: ["#DCD5FF", 420, () => ""],
};

function artHtml(name) {
  const [bg, h, draw] = art[name];
  let inner = `<svg width="600" height="${h}" viewBox="0 0 600 ${h}" xmlns="http://www.w3.org/2000/svg">${draw()}</svg>`;
  if (name === "examPrep") {
    const phone = (f, x, y, crop) => `<div style="position:absolute;left:${x}px;top:${y}px;width:232px;height:460px;border-radius:30px;border:8px solid ${INK};overflow:hidden;background:#EFEBE8"><img src="${data(f)}" style="width:100%;margin-top:${crop}px;display:block"></div>`;
    inner = phone("public/images/study.jpeg", 44, 20, -22) + phone("public/images/library.jpg", 308, 74, -22);
  }
  return `<body style="margin:0"><div style="position:relative;width:600px;height:${h}px;background:${bg};overflow:hidden">${inner}</div>`;
}

// ---------- email building blocks (tables + inline styles) ----------
const T = `role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"`;
const cell = (html, o = {}) => `<tr><td class="px" ${o.bg ? `bgcolor="${o.bg}"` : ""} align="${o.align || "left"}" style="padding:${o.pad || "44px 40px 0"};${o.bg ? `background:${o.bg};` : ""}">${html}</td></tr>`;
const h1 = (t, c = INK) => `<h1 class="h1" style="margin:0;font:800 44px/46px ${HEAD};letter-spacing:-1.2px;color:${c}">${t}</h1>`;
const h2 = (t, c = INK) => `<h2 style="margin:0;font:700 27px/32px ${HEAD};letter-spacing:-.5px;color:${c}">${t}</h2>`;
const p = (t, c = MUTE, m = "14px 0 0") => `<p style="margin:${m};font:400 16px/26px ${BODY};color:${c}">${t}</p>`;
const btn = (t, href, bg = INK, c = "#ffffff") => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 0;display:inline-table"><tr><td bgcolor="${bg}" style="background:${bg};border-radius:10px"><a href="${href}" style="display:inline-block;padding:15px 26px;font:600 16px/20px ${BODY};color:${c};text-decoration:none">${t}</a></td></tr></table>`;
const link = (t, href, c = BLUE) => `<a href="${href}" style="font:600 15px/22px ${BODY};color:${c};text-decoration:underline">${t}</a>`;
const rows = (items) => `<table ${T} style="margin:20px 0 0">${items.map(([a, b, tag]) => `<tr><td style="border-top:1px solid ${LINE};padding:17px 0"><div style="font:600 17px/24px ${BODY};color:${INK}">${a}</div><div style="font:400 15px/23px ${BODY};color:${MUTE};margin-top:3px">${b}</div></td>${tag ? `<td align="right" valign="top" width="96" style="border-top:1px solid ${LINE};padding:19px 0;font:600 13px/20px ${BODY};color:${BLUE}">${tag}</td>` : ""}</tr>`).join("")}</table>`;
const cols = (a, b) => `<table ${T} style="table-layout:fixed;margin:24px 0 0"><tr>${[a, b].map(([bg, html], i) => `${i ? `<td class="gap" width="16"></td>` : ""}<td class="col" valign="top" bgcolor="${bg}" style="background:${bg};border-radius:16px;padding:24px">${html}</td>`).join("")}</tr></table>`;
const ct = (t, d, c = INK, dc = MUTE) => `<div style="font:700 20px/25px ${HEAD};color:${c}">${t}</div><div style="font:400 15px/23px ${BODY};color:${dc};margin-top:8px">${d}</div>`;

const top = (bg, c, right = "") => cell(`<table ${T}><tr><td width="46"><img src="cid:unilifeLogo" width="34" height="34" alt="" style="display:block;border-radius:9px"></td><td style="font:700 18px/34px ${HEAD};color:${c}">UniLife</td><td align="right" style="font:500 14px/34px ${BODY};color:${c}">${right}</td></tr></table>`, { bg, pad: "28px 40px 0" });
const pic = (name, alt) => `<tr><td bgcolor="${art[name][0]}" style="background:${art[name][0]};padding:0"><img src="cid:art-${name}" width="600" alt="${alt}" style="display:block;width:100%;height:auto;border:0"></td></tr>`;
const footer = (extra = "") => cell(`<table ${T}><tr><td style="border-top:1px solid ${LINE};padding:26px 0 36px;font:400 13px/22px ${BODY};color:${MUTE}">
${extra}${[["Instagram", "https://www.instagram.com/unilife_connect"], ["TikTok", "https://www.tiktok.com/@unilife_connect"], ["X", "https://x.com/unilife_connect"], ["WhatsApp", "https://chat.whatsapp.com/I4DTryVfFCPDMqyceqxcQl"]].map(([t, u]) => `<a href="${u}" style="color:${INK};font-weight:600;text-decoration:none">${t}</a>`).join(" &nbsp;&nbsp; ")}<br>
You're getting this because you have a UniLife account.<br>
&copy; {{YEAR}} UniLife. Built by students, for students.<br>
<a href="https://www.unilife.com.ng/policy" style="color:${MUTE}">Privacy</a> &nbsp; <a href="https://www.unilife.com.ng/terms" style="color:${MUTE}">Terms</a> &nbsp; <a href="#" style="color:${MUTE}">Unsubscribe</a></td></tr></table>`, { pad: "48px 40px 0" });

const DL = "https://www.unilife.com.ng/download", WEB = "https://unilife.com.ng", APP = "https://unilife.com.ng/app";
const REG = "https://tally.so/r/q4yGqY";
const hero = (bg, html, pad) => cell(html, { bg, pad: pad || "36px 40px 40px" });

// ---------- the nine emails ----------
const emails = {
  christmas: ["Christmas", () => top("#0F4A3A", "#fff") + pic("christmas", "A Christmas tree made from the UniLife arrow") +
    hero("#0F4A3A", h1("Merry Christmas, {{FIRST_NAME}}.", "#F4EBD6") + p("Close the study hub. Put the notebooks down. You worked hard this semester, and the break is yours.", "#CFE5D6")) +
    cell(p("Whether you're travelling home to family, out with friends, or sleeping off your exams, we wish you peace, real rest and very good food.", INK, "0") + p("From all of us on the UniLife team.", INK) + btn("See what's on around campus", WEB, "#0F4A3A"))],
  newYear: ["New Year", () => top("#2A1E86", "#fff") + hero("#2A1E86", h1("Happy New Year, {{FIRST_NAME}}.", "#fff") + p("We hope {{YEAR}} goes well for you, in your studies and outside them.", "#CFCBF5"), "36px 40px 16px") + pic("newYear", "Four coloured lines turning upward into an arrow") +
    cell(h2("A good place to start") + p("If you have a goal for this semester, update your timetable and academic tracker.") + p("Then reply to this email and tell us one thing you want to get done this year.") + btn("Open UniLife", WEB, "#2A1E86"))],
  newMonth: ["New month", () => top("#BCE1FF", INK) + hero("#BCE1FF", h1("It's {{MONTH_NAME}}. Everyone is back on zero.") + p("Happy new month, {{FIRST_NAME}}. The leaderboard has been wiped, so first place is open.", INK), "36px 40px 28px") + pic("newMonth", "A month of empty days with the first one filled in") +
    cell(h2("Where the points are") + rows([["Campus Wars", "Department against department, faculty against faculty. Pick a side and start earning.", "Live now"], ["Leaderboard", "SP and XP are reset for the new month. Climb from zero with everyone else.", "Reset"], ["Daily streaks", "Open the app today to keep your streak bonus, or start one.", "New"]]) + btn("Claim your daily streak", APP, "#F0533A")) +
    cell(h2("Also better this month") + p("Faster matching with course mates and study groups, quicker search across shared notes, and nearby student sellers in a couple of taps."))],
  monday: ["Monday", () => top(BLUE, "#fff") + hero(BLUE, h1("{{FIRST_NAME}}, come and build this with us.", "#fff") + p("UniLife is made by students. Join 40+ campus builders across 12+ universities.", "#DCE5FF"), "36px 40px 28px") + pic("monday", "Colourful blocks stacked into steps") +
    cell(h2("Two ways in") + cols(["#FFF1CC", ct("Campus Ambassador", "Bring your class on board and climb the leaderboard. Monthly data stipend, merch and cash bonuses.", INK, INK) + btn("Apply", "https://tally.so/r/QKblzg")], ["#DDF0FF", ct("Team Member", "Work on the live product with a student-led team, and grow skills for your CV.", INK, INK) + btn("Join", "https://tally.so/r/Y51Aa0")])) +
    cell(h2("You don't have to code") + p("We need design, writing, social media, video, marketing, operations and community people too.") + `<div style="margin-top:14px">${link("Compare every role", "https://www.unilife.com.ng/join")}</div>`) +
    cell(h2("Not at OOU?") + p("Bring UniLife to your campus. Founding Members get a permanent badge, 500 bonus SP and 0% seller fees for 6 months.") + `<div style="margin-top:14px">${link("Request your campus", "https://www.unilife.com.ng/request")}</div>`)],
  happySunday: ["Sunday", () => top("#FFC531", INK) + hero("#FFC531", h1("Happy Sunday, {{FIRST_NAME}}.") + p("A slow day, then a new week. Here's what's happening on campus before Monday.", INK), "36px 40px 28px") + pic("happySunday", "A rising sun") +
    cell(h2("UniLife is on the Play Store") + p("No more asking around for a link. Install it in a couple of taps, and updates arrive on their own.") + btn("Get the app", DL)) +
    cell(h2("Worth a look today") + rows([["Campus Wars", "A few departments are neck and neck at the top. Check where yours sits."], ["Marketplace", "New sellers and listings went up over the weekend."], ["Leaderboard", "There's still time to climb before this week's board locks."]]))],
  examPrep: ["Exam prep", () => top("#DCD5FF", INK) + hero("#DCD5FF", h1("Exams are close. Start tonight.") + p("Past questions, notes and flashcards in one app, {{FIRST_NAME}}.", INK) + btn("Start studying", WEB), "36px 40px 32px") + pic("examPrep", "The UniLife Study Hub and Library screens") +
    cell(cols(["#F3F0FF", ct("Library", "Past questions, lecture notes and textbook summaries. No more begging course mates.")], ["#F3F0FF", ct("Study Hub", "Make your own flashcards or take a practice quiz before the real thing.")]), { pad: "20px 40px 0" }) +
    cell(p("300+ students already study with UniLife.", INK, "0"), { pad: "28px 40px 0" })],
  oouChallenge: ["OOU challenge", () => top("#0C1A4B", "#fff", `<img src="cid:oouLogo" width="40" alt="Olabisi Onabanjo University" style="display:inline-block;vertical-align:middle;background:#fff;border-radius:8px;padding:4px">`) + pic("oouChallenge", "Four coloured paths joining into one arrow") +
    hero("#0C1A4B", h1("Got a venture idea? OOU wants it.", "#fff") + p("The OOU Entrepreneurship and Innovation Challenge is open to every faculty. Applications close October 4.", "#C9D3F5") + btn("Register your team", REG, "#FFC94D", INK), "24px 40px 44px") +
    cell(h2("Pick one of four tracks") + cols(["#E3F7EC", ct("Waste-to-Wealth", "Turn waste into a product or service that sells.", INK, INK)], ["#FFF1CC", ct("Digital Agriculture", "Technology for farming and agribusiness.", INK, INK)]).replace("24px 0 0", "24px 0 16px") + cols(["#DDF0FF", ct("Student Employability", "Help students build skills and get hired.", INK, INK)], ["#FFE6DD", ct("Community Health", "Better health access on and around campus.", INK, INK)]).replace("24px 0 0", "0")) +
    cell(h2("What you get") + p("A team from across faculties, mentorship from the Directorate, help building a prototype, and a chance to test it with real users.")) +
    cell(h2("Before you ask") + rows([["Do I need a team?", "No. Apply alone and we'll match you."], ["Does the idea have to be finished?", "No. A rough concept is enough to start."]])),
    `In partnership with Olabisi Onabanjo University, Directorate of Entrepreneurship and Innovation.<br><br>`],
  update: ["App update", () => top("#FF8562", INK, "v1.0.1") + hero("#FF8562", h1("Dark mode is here. So are eight other things.") + p("You asked in the group chats, {{FIRST_NAME}}. It's all in this update.", INK), "36px 40px 28px") + pic("update", "A large switch turned on") +
    cell(h2("New") + rows([["Study Assistant", "Upload your notes and get instant answers and summaries."], ["Marketplace v2", "Seller ratings, saved items and category filters."], ["Dark mode", "Every screen. Switch it on in your profile."]]) + btn("Update the app", DL)) +
    cell(cols(["#F1F4FD", ct("Improved", "Feed loads 3&times; faster on slow connections.<br><br>Notifications grouped by priority.<br><br>Leaderboards reset weekly.")], ["#F1F4FD", ct("Fixed", "Duplicate messages in group chat.<br><br>PDF crashes in Study Hub.<br><br>Photo uploads on some Android phones.")]), { pad: "20px 40px 0" })],
  oouCondolence: ["Condolence", () => cell(`<img src="cid:unilifeLogo" width="34" height="34" alt="UniLife" style="display:block;border-radius:9px">`, { pad: "44px 40px 0" }) +
    cell(`<h1 style="margin:0;font:700 32px/39px ${HEAD};letter-spacing:-.6px;color:${INK}">Our hearts are with the OOU community.</h1>` +
      ["Hi {{FIRST_NAME}},", "Today has been a heavy day for our community. We are deeply saddened by the loss of a 200-level student in an incident involving an OOU bus. No words are enough for a loss like this. Our thoughts are with his family, his friends, and everyone at OOU who is grieving tonight. May God comfort those who loved him.", "We also know today was exhausting for so many of you. Many had to walk long distances in the rain just to get home. We're sorry for what you went through, because no one should have to struggle like that.", "If you're travelling in the coming days, please put your safety above every rush:"].map((t, i) => p(t, INK, i ? "16px 0 0" : "26px 0 0")).join("") +
      rows([["Wait for the next one", "No class, exam or appointment is worth your life. If a bus looks overcrowded or unsafe, step back."], ["Check the door", "If you're seated near it, make sure it is fully closed before the vehicle moves."], ["Look out for one another", "Speak up if something doesn't look safe."]]) +
      p("Please take care of yourselves tonight, and check in on your friends and roommates. If you're struggling with what happened, reach out to someone you trust.", INK, "10px 0 0") + p("With heartfelt condolences,<br><strong>The UniLife Team</strong>", INK, "16px 0 0"), { pad: "30px 40px 0" })],
};

const FONTS = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Inter:wght@400;500;600;700&display=swap";
const doc = (title, body) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<link href="${FONTS.replace(/&/g, "&amp;")}" rel="stylesheet">
<style>@media (max-width:599px){.px{padding-left:24px!important;padding-right:24px!important}.h1{font-size:36px!important;line-height:39px!important}.col{display:block!important;width:auto!important}.gap{display:block!important;height:16px!important}}</style></head>
<body style="margin:0;padding:0;background:#ffffff"><table ${T}><tr><td align="center"><table ${T} style="max-width:600px;background:#ffffff">${body}</table></td></tr></table></body></html>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 600, height: 800 }, deviceScaleFactor: 2 });
  const ok = async () => { await page.evaluate(() => document.fonts.ready); };
  for (const name of Object.keys(art)) {
    await page.setContent(artHtml(name));
    await page.locator("body>div").screenshot({ path: path.join(ART_DIR, `${name}.png`) });
  }
  const shots = {};
  for (const [name, [label, body, extra]] of Object.entries(emails)) {
    const html = doc(label, body() + footer(extra));
    fs.writeFileSync(DRAFTS.includes(name) ? path.join(__dirname, "html", `${name}.html`) : path.join(ROOT, "campaigns", name, "index.html"), html);
    const view = html.replace(/cid:art-(\w+)/g, (_, n) => data(`public/images/email/${n}.png`)).replace(/cid:unilifeLogo/g, data("public/assets/UniLife.png")).replace(/cid:oouLogo/g, data("public/assets/OOU.png"))
      .replace(/{{FIRST_NAME}}/g, "Ada").replace(/{{MONTH_NAME}}/g, "February").replace(/{{YEAR}}/g, name === "christmas" ? "2026" : "2027");
    await page.setViewportSize({ width: 600, height: 800 });
    await page.setContent(view, { waitUntil: "networkidle" }); await ok();
    shots[name] = `data:image/png;base64,${(await page.screenshot({ fullPage: true })).toString("base64")}`;
    await page.setViewportSize({ width: 375, height: 800 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth);
    if (over > 375) console.log(`${name}: overflows on mobile (${over}px)`);
    if (process.env.MOBILE_DIR) await page.screenshot({ path: path.join(process.env.MOBILE_DIR, `m_${name}.png`), fullPage: true });
  }
  const columns = [["christmas", "monday", "oouCondolence"], ["newYear", "oouChallenge", "happySunday"], ["newMonth", "update", "examPrep"]];
  await page.setViewportSize({ width: 1560, height: 900 });
  await page.setContent(`<link href="${FONTS}" rel="stylesheet"><body style="margin:0;background:#E9ECF3;color:${INK};padding:56px 60px 60px">
    <div style="display:flex;align-items:center;gap:18px;margin-bottom:44px"><img src="${data("public/assets/UniLife.png")}" style="width:60px;border-radius:15px"><div style="font:800 46px/1 ${HEAD};letter-spacing:-1.2px">UniLife email redesign</div></div>
    <div style="display:flex;gap:45px;align-items:flex-start">${columns.map((c) => `<div style="width:450px">${c.map((n) => `<div style="font:700 22px/28px ${HEAD};margin:0 0 12px">${emails[n][0]}</div><img src="${shots[n]}" style="display:block;width:450px;border-radius:14px;margin:0 0 44px">`).join("")}</div>`).join("")}</div>`, { waitUntil: "networkidle" });
  await ok();
  await page.screenshot({ path: path.join(__dirname, "all-templates.png"), fullPage: true });
  await browser.close();
})();
