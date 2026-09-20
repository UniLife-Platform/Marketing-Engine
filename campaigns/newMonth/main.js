const fs = require("fs");
const path = require("path");
const { htmlToText } = require("../../emailUtils");

// ==========================================
// CAMPAIGN-LEVEL VALUES
// These are the same for every recipient, so they're resolved once,
// here, at module load — as opposed to {{FIRST_NAME}}, which is
// per-recipient and gets filled in later by send.js's personalize()
// during the send loop.
//
// index.html lives right next to this file, so it's read directly —
// no more going through the shared /emails lookup.
// ==========================================
const now = new Date();
const monthName = new Intl.DateTimeFormat("en-US", { month: "long" }).format(now); // e.g. "October"
const monthUpper = monthName.toUpperCase(); // e.g. "OCTOBER"
const currentYear = String(now.getFullYear());

// Personalized subject (FIRST_NAME is resolved later, per recipient)
const subject = `Welcome to ${monthName}, {{FIRST_NAME}}! 🚀`;

const rawHtml = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8");

// Fill in the campaign-level placeholders now; leave {{FIRST_NAME}}
// in place for send.js to personalize per recipient.
const html = rawHtml
  .replace(/{{MONTH_NAME}}/g, monthName)
  .replace(/{{MONTH_UPPER}}/g, monthUpper)
  .replace(/{{YEAR}}/g, currentYear);

// Plain-text fallback, derived straight from the same HTML so it never
// drifts out of sync with the real template. {{FIRST_NAME}} stays as a
// placeholder for the same per-recipient personalization pass.
const text = htmlToText(html);

// UniLife's logo is attached automatically by send.js for every
// campaign — this one doesn't need anything extra.
const attachments = [];

module.exports = { subject, html, text, attachments };