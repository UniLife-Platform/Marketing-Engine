const fs = require("fs");
const path = require("path");

// Raw, non-campaign templates only (the workflow_dispatch "template_file"
// ad-hoc path). Full campaigns now live in campaigns/<name>/index.html
// instead, colocated with their main.js — this folder is just for
// one-off sends you don't want to write a whole campaign script for.
const EMAILS_DIR = path.join(__dirname, "emails");

// Shared assets used across every campaign (logos, etc). Moved out of
// /emails so they're not mixed in with either templates or campaigns.
const ASSETS_DIR = path.join(__dirname, "public", "assets");

// ==========================================
// AUDIENCE RESOLUTION
// audience: "test" | "all" | "specific_uni"
// Returns [{ email, firstName, id }]
// ==========================================
async function getUsersForAudience(supabase, audience, university, testEmail) {
  if (audience === "test") {
    if (!testEmail) throw new Error("TEST_EMAIL or EMAIL_USER must be set for test mode.");

    const { data, error } = await supabase
      .from("profiles")
      .select("id, email, full_name, username, university")
      .eq("email", testEmail);

    if (error) throw error;

    const row = data && data[0];
    if (!row) {
      console.log(`⚠️  TEST_EMAIL (${testEmail}) has no matching row in profiles — sending with a placeholder name.`);
      return [{ email: testEmail, firstName: "Founder" }];
    }

    const firstName = row.full_name?.trim()?.split(" ")[0] || row.username?.trim() || "Student";
    return [{ id: row.id, email: row.email, firstName }];
  }

  let query = supabase
    .from("profiles")
    .select("id, email, full_name, username, university")
    .not("email", "is", null)
    .or("is_banned.is.null,is_banned.eq.false")
    .or("is_restricted.is.null,is_restricted.eq.false");

  if (audience === "specific_uni") {
    if (!university) throw new Error("audience 'specific_uni' requires a university name.");
    query = query.ilike("university", `%${university}%`);
  }

  const { data, error } = await query;
  if (error) throw error;

  const map = new Map();
  data.forEach((u) => {
    if (!u.email || map.has(u.email)) return;
    const firstName = u.full_name?.trim()?.split(" ")[0] || u.username?.trim() || "Student";
    map.set(u.email, { id: u.id, email: u.email, firstName });
  });
  return Array.from(map.values());
}

// ==========================================
// RAW TEMPLATES (scans /emails — ad-hoc sends only)
// ==========================================
function getAvailableTemplates() {
  if (!fs.existsSync(EMAILS_DIR)) {
    throw new Error(`No /emails folder found at ${EMAILS_DIR}. Create it and drop your .html files inside.`);
  }
  const files = fs.readdirSync(EMAILS_DIR).filter((f) => f.endsWith(".html"));
  if (files.length === 0) {
    throw new Error(`No .html files found in ${EMAILS_DIR}`);
  }
  return files;
}

function loadTemplate(filename) {
  return fs.readFileSync(path.join(EMAILS_DIR, filename), "utf-8");
}

function filenameToLabel(filename) {
  return filename
    .replace(".html", "")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function filenameToSubject(filename) {
  const name = filename.replace(".html", "").replace(/[-_]/g, " ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// ==========================================
// PERSONALIZATION
// ==========================================
function personalize(str, firstName) {
  const now = new Date();
  const monthName = new Intl.DateTimeFormat("en-US", { month: "long" }).format(now);
  const monthUpper = monthName.toUpperCase();
  const year = String(now.getFullYear());

  return (str || "")
    .replace(/{{FIRST_NAME}}/g, firstName || "Student")
    .replace(/{{MONTH_NAME}}/g, monthName)
    .replace(/{{MONTH_UPPER}}/g, monthUpper)
    .replace(/{{YEAR}}/g, year);
}

function htmlToText(html) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ==========================================
// INLINE IMAGE (CID ATTACHMENT)
// Reads from public/assets instead of /emails. Matches any
// <img src="cid:...">  in a template — pass whichever filename/cid
// pair a given campaign needs (UniLife.png/unilifeLogo,
// OOU.png/oouLogo, etc). Returns null if the file isn't there yet,
// so callers can skip it gracefully instead of erroring.
// ==========================================
function getLogoAttachment(filename = "UniLife.png", cid = "unilifeLogo") {
  const logoPath = path.join(ASSETS_DIR, filename);
  if (!fs.existsSync(logoPath)) return null;
  return { filename, path: logoPath, cid };
}

module.exports = {
  EMAILS_DIR,
  ASSETS_DIR,
  getUsersForAudience,
  getAvailableTemplates,
  loadTemplate,
  filenameToLabel,
  filenameToSubject,
  personalize,
  htmlToText,
  getLogoAttachment,
};