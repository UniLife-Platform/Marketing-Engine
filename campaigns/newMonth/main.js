const { loadTemplate, htmlToText } = require("../../emailUtils");

// ==========================================
// CAMPAIGN-LEVEL VALUES
// These are the same for every recipient, so they're resolved once,
// here, at module load — as opposed to {{FIRST_NAME}}, which is
// per-recipient and gets filled in later by mailerEngine's personalize()
// during the send loop.
// ==========================================
const now = new Date();
const monthName = new Intl.DateTimeFormat("en-US", { month: "long" }).format(now); // e.g. "August"
const monthUpper = monthName.toUpperCase(); // e.g. "AUGUST"
const currentYear = now.getFullYear();

// Personalized subject (FIRST_NAME is resolved later, per recipient)
const subject = `Welcome to ${monthName}, {{FIRST_NAME}}! 🚀`;

// Pull the actual template from /emails instead of hand-building markup
// here — this is the same HTML file used for the manual "update"-style
// send, kept in sync with that design system.
const rawHtml = loadTemplate("new_month.html");

// Fill in the campaign-level placeholders now; leave {{FIRST_NAME}}
// in place for mailerEngine to personalize per recipient.
const html = rawHtml
  .replace(/{{MONTH_NAME}}/g, monthName)
  .replace(/{{MONTH_UPPER}}/g, monthUpper)
  .replace(/{{YEAR}}/g, currentYear);

// Plain-text fallback, derived straight from the same HTML so it never
// drifts out of sync with the real template. {{FIRST_NAME}} stays as a
// placeholder for the same per-recipient personalization pass.
const text = htmlToText(html);

const attachments = [];

module.exports = { subject, html, text, attachments };