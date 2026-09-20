const fs = require("fs");
const path = require("path");
const { htmlToText } = require("../../emailUtils");

// ==========================================
// CAMPAIGN-LEVEL VALUES
// Only {{YEAR}} varies here (the copy itself is evergreen — "Happy
// Sunday" doesn't need a date). {{FIRST_NAME}} is left in place for
// mailerEngine/send.js's personalize() to fill in per recipient.
//
// index.html lives right next to this file now, so it's just read
// directly — no more going through a shared /emails lookup.
// ==========================================
const now = new Date();
const currentYear = now.getFullYear();

const subject = `Happy Sunday, {{FIRST_NAME}}! UniLife is now on the Play Store 📲`;

const rawHtml = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8");

const html = rawHtml.replace(/{{YEAR}}/g, currentYear);

const text = htmlToText(html);

// UniLife's logo is attached automatically by send.js for every
// campaign — this one doesn't need anything extra.
const attachments = [];

module.exports = { subject, html, text, attachments };