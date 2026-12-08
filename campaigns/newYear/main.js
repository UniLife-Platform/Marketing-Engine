const fs = require("fs");
const path = require("path");
const { htmlToText } = require("../../emailUtils");

const currentYear = new Date().getFullYear();
const subject = `{{FIRST_NAME}}, a note for ${currentYear}`;
const html = fs
  .readFileSync(path.join(__dirname, "index.html"), "utf-8")
  .replace(/{{YEAR}}/g, currentYear);

module.exports = { subject, html, text: htmlToText(html), attachments: [] };