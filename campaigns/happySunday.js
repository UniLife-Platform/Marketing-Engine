const { loadTemplate, htmlToText } = require("../emailUtils");

// ==========================================
// CAMPAIGN-LEVEL VALUES
// Only {{YEAR}} varies here (the copy itself is evergreen — "Happy
// Sunday" doesn't need a date). {{FIRST_NAME}} is left in place for
// mailerEngine/send.js's personalize() to fill in per recipient.
// ==========================================
const now = new Date();
const currentYear = now.getFullYear();

const subject = `Happy Sunday, {{FIRST_NAME}}! UniLife is now on the Play Store 📲`;

const rawHtml = loadTemplate("happy_sunday.html");

const html = rawHtml.replace(/{{YEAR}}/g, currentYear);

const text = htmlToText(html);

const attachments = [];

module.exports = { subject, html, text, attachments };
