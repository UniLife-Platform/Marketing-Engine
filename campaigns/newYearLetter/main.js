// Plain letter version of newYear, to test whether it reaches Gmail's Primary
// tab more often. No images, buttons or social links on purpose.
const fs = require("fs");
const path = require("path");
const { htmlToText } = require("../../emailUtils");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8");

// Keep the paragraphs in the plain-text version, and its unsubscribe link.
const text = html
  .split("</p>")
  .map(htmlToText)
  .filter(Boolean)
  .join("\n\n")
  .replace(/Unsubscribe$/, "Unsubscribe: {{unsubscribe_url}}");

module.exports = {
  subject: "Happy New Year, {{FIRST_NAME}}",
  html,
  text,
  attachments: [],
};
