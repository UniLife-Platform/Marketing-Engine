const fs = require("fs");
const path = require("path");
const { htmlToText } = require("../../emailUtils");

// ==========================================
// CAMPAIGN-LEVEL VALUES
// Only {{YEAR}} varies here — the copy itself is evergreen for any
// exam season. {{FIRST_NAME}} is left in place for send.js's
// personalize() to fill in per recipient.
//
// index.html lives right next to this file, so it's read directly —
// no more going through the shared /emails lookup.
// ==========================================
const now = new Date();
const currentYear = now.getFullYear();

const subject = `Crush your exams with UniLife, {{FIRST_NAME}} 📚`;

const rawHtml = fs.readFileSync(path.join(__dirname, "index.html"), "utf-8");

const html = rawHtml.replace(/{{YEAR}}/g, currentYear);

const text = htmlToText(html);

// ==========================================
// INLINE IMAGES
// This campaign is the only one with body imagery: two screenshots
// referenced as <img src="cid:studyhub"> and <img src="cid:library">.
// They used to be read from /assets, which no longer exists — they now
// live in public/images. Each is included only if the file is actually
// on disk, so a missing screenshot degrades to a broken <img> rather
// than crashing the whole send.
//
// UniLife's own logo is attached automatically by send.js on top of
// whatever this list contains.
// ==========================================
const IMAGES_DIR = path.join(__dirname, "..", "..", "public", "images");

const bodyImages = [
  { filename: "study.jpeg", cid: "studyhub" },
  { filename: "library.jpg", cid: "library" },
];

const attachments = bodyImages
  .map(({ filename, cid }) => ({
    filename,
    path: path.join(IMAGES_DIR, filename),
    cid,
  }))
  .filter((attachment) => {
    if (fs.existsSync(attachment.path)) return true;
    console.warn(`⚠️  examPrep: missing image ${attachment.filename} — skipping (cid:${attachment.cid} will not render).`);
    return false;
  });

module.exports = { subject, html, text, attachments };
