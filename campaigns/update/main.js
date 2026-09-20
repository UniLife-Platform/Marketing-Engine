const fs = require("fs");
const path = require("path");
const { htmlToText } = require("../../emailUtils");

// ==========================================
// CAMPAIGN-LEVEL VALUES
// Promoted from the old emails/update.html raw template so it gets the
// same treatment as every other campaign: a real subject line, a
// personalized greeting, and a plain-text part derived from the same
// HTML.
//
// {{FIRST_NAME}} is left in place for send.js's personalize() to fill
// in per recipient. {{MONTH_NAME}} / {{MONTH_UPPER}} / {{YEAR}} are
// also available if you add them to index.html later — personalize()
// resolves all four.
//
// index.html lives right next to this file, so it's read directly.
// ==========================================
const now = new Date();
const currentYear = now.getFullYear();

const subject = `{{FIRST_NAME}}, here's what's new on UniLife ✨`;

const rawHtml = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8");

const html = rawHtml.replace(/{{YEAR}}/g, currentYear);

const text = htmlToText(html);

// UniLife's logo is attached automatically by send.js for every
// campaign — this template's <img src="cid:unilifeLogo"> resolves
// against that, so nothing extra is needed here.
const attachments = [];

module.exports = { subject, html, text, attachments };
