// Preview: node sync-list.js     Submit: node sync-list.js --apply
require("@dotenvx/dotenvx").config();
const { createClient } = require("@supabase/supabase-js");
const { getUsersForAudience } = require("./emailUtils");

const FORM_IDS = [
  "sbform_f46edca9f59c9f4e4a10e512", // list 1
  "sbform_5a7f19b93ea86ea527e9ae25",            // list 2
];
const LIST_LIMIT = 499;
const formUrl = (id) => `https://api.sendbyte.africa/v1/public/forms/${id}/submit`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getSignupDates(supabase) {
  const dates = new Map();
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    if (!data.users.length) return dates;
    data.users.forEach((u) => dates.set(u.id, u.created_at));
  }
}

(async () => {
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const audience = process.env.AUDIENCE || "all";
  // Splitting by position is only consistent for the full audience
  if (audience !== "all") throw new Error('List sync only supports AUDIENCE="all".');

  const users = await getUsersForAudience(supabase, audience, null);
  const dates = await getSignupDates(supabase);
  const key = (u) => `${dates.get(u.id) || "9999"}|${u.id}`;
  users.sort((a, b) => key(a).localeCompare(key(b)));

  console.log(`${users.length} user(s) in "${audience}".`);
  FORM_IDS.forEach((_, n) => {
    const count = users.slice(n * LIST_LIMIT, (n + 1) * LIST_LIMIT).length;
    console.log(`List ${n + 1}: ${count} user(s)`);
  });
  if (!process.argv.includes("--apply")) return console.log("Preview only. Nothing submitted.");
  if (FORM_IDS.some((id) => !id.startsWith("sbform_"))) throw new Error("Add the second form ID first.");
  if (users.length > FORM_IDS.length * LIST_LIMIT) throw new Error("Too many users. Add another form ID.");

  let ok = 0;
  let skipped = 0;
  let failed = 0;
  for (const [i, user] of users.entries()) {
    const list = Math.floor(i / LIST_LIMIT);
    for (let attempt = 1; ; attempt++) {
      const res = await fetch(formUrl(FORM_IDS[list]), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, name: user.firstName }),
      });
      if (res.status === 429 && attempt < 5) {
        await sleep(attempt * 15000);
        continue;
      }
      if (res.ok) ok++;
      else {
        const body = await res.text();
        const who = `#${i + 1} (list ${list + 1}, user ${user.id})`;
        if (res.status === 422 && /email address does not look valid/i.test(body)) {
          skipped++;
          console.log(`${who} skipped: invalid email`);
        } else {
          failed++;
          console.log(`${who} failed: ${res.status} ${body.slice(0, 200)}`);
        }
      }
      break;
    }
    await sleep(1000);
  }
  console.log(`Submitted: ${ok}, skipped: ${skipped}, failed: ${failed}`);
  if (failed) process.exitCode = 1;
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});