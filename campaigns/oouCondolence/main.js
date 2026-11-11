const fs = require("fs");
const path = require("path");
const { htmlToText } = require("../../emailUtils");

// ==========================================
// CAMPAIGN-LEVEL VALUES
// One-off condolence message to UniLife users after the loss of a
// 200-level OOU student in a bus incident. Deliberately plain: no emoji,
// no CTA, no promotional copy.
//
// {{FIRST_NAME}} is left in place for send.js's personalize() to fill
// in per recipient. {{YEAR}} is resolved here (not used in the copy
// today, but kept so the template stays consistent with other campaigns).
//
// index.html lives right next to this file, so it's read directly.
// ==========================================
const now = new Date();
const currentYear = now.getFullYear();

const subject = `Our hearts are with the OOU community`;

const rawHtml = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8");

const html = rawHtml.replace(/{{YEAR}}/g, currentYear);

const text = htmlToText(html);

// UniLife's logo is attached automatically by send.js for every
// campaign — the small <img src="cid:unilifeLogo"> at the top of
// index.html resolves against that, so nothing extra is needed here.
const attachments = [];

module.exports = { subject, html, text, attachments };
