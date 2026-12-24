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
// Reads from public.email_audience (sql/002_email_audience_view.sql),
// a view that joins profiles with auth.users so email-confirmation
// status is queryable — it isn't a profiles column. The view already
// excludes banned/restricted users and rows with no email, so every
// audience below just adds its own filter on top.
//
// "all" is literally everyone in the view — confirmed and unconfirmed
// both. Note that ~361 of ~450 users have never confirmed their email
// (auth.users.email_confirmed_at is null), so "all" still carries
// bounce/spam-complaint risk on every send; "confirmed" is there if
// you want to send without that risk, and "unconfirmed" if you want to
// target only them (e.g. a "please verify your email" nudge).
//
// To add a new audience: add one entry to AUDIENCES. Each entry gets
// the base (already-filtered) query and returns the query with its own
// filter applied. send.js, the interactive CLI, and the workflow
// dropdown should all list audience names by reading AUDIENCE_NAMES so
// they can't drift out of sync with what's actually implemented here.
// ==========================================
// A diagnostic pass on the live data confirmed there's no reliable way
// to recover a real university for profiles that never had one set:
// universities.matric_pattern is unset everywhere and
// verification_submissions is empty, so matric-number matching is a
// dead end. This sentinel represents that "genuinely unknown" bucket
// explicitly, rather than silently guessing (e.g. defaulting to OOU).
const UNKNOWN_UNIVERSITY = "Unknown / not set";

const AUDIENCES = {
  all: (query) => query,

  confirmed: (query) => query.eq("email_confirmed", true),

  unconfirmed: (query) => query.eq("email_confirmed", false),

  specific_uni: (query, university) => {
    if (!university)
      throw new Error("audience 'specific_uni' requires a university name.");
    if (university === UNKNOWN_UNIVERSITY) {
      return query.is("effective_university", null);
    }
    return query.ilike("effective_university", `%${university}%`);
  },

  dormant: (query) => {
    const THIRTY_DAYS_AGO = new Date(
      Date.now() - 30 * 24 * 60 * 60 * 1000,
    ).toISOString();
    return query.lt("last_seen", THIRTY_DAYS_AGO);
  },
};

const AUDIENCE_NAMES = Object.keys(AUDIENCES); // does not include "test", which is handled separately

function rowToRecipient(row) {
  const firstName =
    row.full_name?.trim()?.split(" ")[0] || row.username?.trim() || "Student";
  return { id: row.id, email: row.email, firstName };
}

async function getUsersForAudience(supabase, audience, university, testEmail) {
  if (audience === "test") {
    if (!testEmail)
      throw new Error("TEST_EMAIL or EMAIL_USER must be set for test mode.");

    // TEST_EMAIL may hold several addresses separated by commas.
    const emails = [...new Set(testEmail.split(",").map((e) => e.trim()).filter(Boolean))];
    if (emails.length === 0) throw new Error("TEST_EMAIL has no addresses in it.");

    const { data, error } = await supabase
      .from("email_audience")
      .select("id, email, full_name, username")
      .in("email", emails);

    if (error) throw error;

    return emails.map((email) => {
      const row = data?.find((r) => r.email.toLowerCase() === email.toLowerCase());
      if (row) return rowToRecipient(row);
      console.log(
        "⚠️  A test address has no matching row in email_audience — sending with a placeholder name.",
      );
      return { email, firstName: "Founder" };
    });
  }

  const applyAudience = AUDIENCES[audience];
  if (!applyAudience) {
    throw new Error(
      `Unknown audience "${audience}". Known audiences: test, ${AUDIENCE_NAMES.join(", ")}`,
    );
  }

  // Supabase returns at most 1,000 rows per request, so read page by page.
  const data = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const baseQuery = supabase
      .from("email_audience")
      .select("id, email, full_name, username");
    const { data: rows, error } = await applyAudience(baseQuery, university)
      .order("id")
      .range(from, from + pageSize - 1);
    if (error) throw error;
    data.push(...rows);
    if (rows.length < pageSize) break;
  }

  const map = new Map();
  data.forEach((row) => {
    if (!row.email || map.has(row.email)) return;
    map.set(row.email, rowToRecipient(row));
  });
  return Array.from(map.values());
}

// ==========================================
// UNIVERSITY BREAKDOWN
// Powers the "specific_uni" picker: instead of typing a name and
// hoping it matches, this shows every university actually present in
// email_audience with a live recipient count, so you pick from what's
// real rather than guessing spelling or whether anyone's even there.
// Sorted by count descending.
//
// Rows with no university set are grouped under UNKNOWN_UNIVERSITY
// rather than dropped or folded into a guess — see that constant's
// comment for why. It shows up as its own selectable line so you can
// consciously choose to target (or exclude) it, rather than it being
// invisible.
// ==========================================
async function getUniversityBreakdown(supabase) {
  const { data, error } = await supabase
    .from("email_audience")
    .select("effective_university");

  if (error) throw error;

  const counts = new Map();
  data.forEach((row) => {
    const uni = row.effective_university?.trim() || UNKNOWN_UNIVERSITY;
    counts.set(uni, (counts.get(uni) || 0) + 1);
  });

  return Array.from(counts.entries())
    .map(([university, count]) => ({ university, count }))
    .sort((a, b) => b.count - a.count);
}

// ==========================================
// RAW TEMPLATES (scans /emails — ad-hoc sends only)
// ==========================================
function getAvailableTemplates() {
  if (!fs.existsSync(EMAILS_DIR)) {
    throw new Error(
      `No /emails folder found at ${EMAILS_DIR}. Create it and drop your .html files inside.`,
    );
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
  const monthName = new Intl.DateTimeFormat("en-US", { month: "long" }).format(
    now,
  );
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
    .replace(/<head[\s\S]*?<\/head>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&copy;/g, "©")
    .replace(/&times;/g, "×")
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

// Plain-text version of a campaign: keeps the paragraphs, the button's link
// and the unsubscribe link, which htmlToText would drop.
function campaignText(html) {
  return html
    .replace(/<a\b[^>]*href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2: $1")
    .replace(/<a\b[^>]*href="#"[^>]*>\s*Unsubscribe\s*<\/a>/gi, "Unsubscribe: {{unsubscribe_url}}")
    .replace(/<head[\s\S]*?<\/head>/gi, "")
    .split(/<\/(?:p|h1|table)>/i)
    .map(htmlToText)
    .filter(Boolean)
    .join("\n\n");
}

module.exports = {
  EMAILS_DIR,
  ASSETS_DIR,
  AUDIENCE_NAMES,
  getUsersForAudience,
  getUniversityBreakdown,
  getAvailableTemplates,
  loadTemplate,
  filenameToLabel,
  filenameToSubject,
  personalize,
  htmlToText,
  getLogoAttachment,
  campaignText,
};
