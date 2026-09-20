const fs = require("fs");
const path = require("path");
const { htmlToText, getLogoAttachment } = require("../../emailUtils");

// ==========================================
// CAMPAIGN-LEVEL VALUES
// Only {{YEAR}} varies here — the copy itself is evergreen for the
// challenge cycle. {{FIRST_NAME}} is left in place for
// mailerEngine/send.js's personalize() to fill in per recipient.
//
// index.html lives right next to this file now, so it's just read
// directly — no more going through a shared /emails lookup.
// ==========================================
const now = new Date();
const currentYear = now.getFullYear();

const subject = `{{FIRST_NAME}}, the OOU Entrepreneurship Challenge is open 🚀`;

const rawHtml = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8");

const html = rawHtml.replace(/{{YEAR}}/g, currentYear);

const text = htmlToText(html);

// UniLife's own logo is attached automatically by send.js for every
// campaign — this only needs to add the OOU logo on top of that.
// Reads from public/assets/OOU.png. Swap the filename if you save it
// under a different name.
const oouLogo = getLogoAttachment("OOU.png", "oouLogo");
const attachments = oouLogo ? [oouLogo] : [];

module.exports = { subject, html, text, attachments };