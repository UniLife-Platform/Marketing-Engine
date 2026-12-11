// Preview: node sync-list.js     Submit: node sync-list.js --apply
// Leaves list 1 untouched and submits everyone else to list 2.
require("@dotenvx/dotenvx").config();
const { createClient } = require("@supabase/supabase-js");
const { getUsersForAudience } = require("./emailUtils");
const { readListEmails } = require("./lists");

const LIST2_FORM_ID = "sbform_3fe1e77d911dd11d145f9c6c";
const LIST_LIMIT = 499;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const list1Id = (process.env.SENDBYTE_LIST_ID || "").split(",")[0].trim();
  if (!list1Id) throw new Error("SENDBYTE_LIST_ID is not set.");

  const inList1 = await readListEmails(list1Id);
  const all = await getUsersForAudience(supabase, process.env.AUDIENCE || "all", null);
  const users = all.filter((u) => !inList1.has(u.email.trim().toLowerCase()));

  console.log(`List 1: ${inList1.size} subscriber(s). For list 2: ${users.length} user(s).`);
  if (!process.argv.includes("--apply")) return console.log("Preview only. Nothing submitted.");
  if (!LIST2_FORM_ID.startsWith("sbform_")) throw new Error("Add the second form ID first.");
  if (users.length > LIST_LIMIT) throw new Error("More users than list 2 can hold.");

  let ok = 0;
  let skipped = 0;
  let failed = 0;
  for (const [i, user] of users.entries()) {
    for (let attempt = 1; ; attempt++) {
      const res = await fetch(`https://api.sendbyte.africa/v1/public/forms/${LIST2_FORM_ID}/submit`, {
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
        const who = `#${i + 1} (user ${user.id})`;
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
