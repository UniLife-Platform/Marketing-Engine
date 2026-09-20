const fs = require("fs");
const path = require("path");
const { htmlToText } = require("../../emailUtils");

// ==========================================
// CAMPAIGN-LEVEL VALUES
// Only {{YEAR}} varies here — the copy itself is evergreen for the
// turn of the year. {{FIRST_NAME}} is left in place for send.js's
// personalize() to fill in per recipient.
//
// Note: this campaign is scheduled for Jan 1, so `new Date()` already
// lands in the NEW year by the time it runs. {{YEAR}} is therefore the
// year being welcomed, not the one just ended — which is what both the
// footer and the subject line want.
//
// index.html lives right next to this file, so it's read directly —
// no more going through the shared /emails lookup.
// ==========================================
const now = new Date();
const currentYear = now.getFullYear();

const subject = `Happy New Year, {{FIRST_NAME}}! Let's conquer ${currentYear} together 🎆🚀`;

const rawHtml = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8");

const html = rawHtml.replace(/{{YEAR}}/g, currentYear);

const text = htmlToText(html);

// UniLife's logo is attached automatically by send.js for every
// campaign — this one doesn't need anything extra.
const attachments = [];

module.exports = { subject, html, text, attachments };
