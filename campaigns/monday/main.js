const fs = require("fs");
const path = require("path");
const { htmlToText } = require("../../emailUtils");

// ==========================================
// CAMPAIGN-LEVEL VALUES
// Only {{YEAR}} varies here. {{FIRST_NAME}} is left in place for
// mailerEngine/send.js's personalize() to fill in per recipient.
//
// index.html lives right next to this file, so it's read directly.
// ==========================================
const now = new Date();
const currentYear = now.getFullYear();

const subject = `Happy Monday, {{FIRST_NAME}}! Build with UniLife 🛠️`;

const rawHtml = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8");

const html = rawHtml.replace(/{{YEAR}}/g, currentYear);

const text = htmlToText(html);

// UniLife's logo is attached automatically by send.js for every
// campaign. This email doesn't use the OOU logo, so nothing extra here.
const attachments = [];

module.exports = { subject, html, text, attachments };
