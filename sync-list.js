// Preview: node sync-list.js     Submit: node sync-list.js --apply
// Adds everyone who is not on the main SendByte list yet to that list.
require("@dotenvx/dotenvx").config();
const { createClient } = require("@supabase/supabase-js");
const { getUsersForAudience } = require("./emailUtils");
const { getListIds, readListEmails, readRetiredUnsubscribes } = require("./lists");

// The signup form that feeds the main list (the list in SENDBYTE_LIST_ID).
const FORM_ID = "sbform_f46edca9f59c9f4e4a10e512";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const onList = await readListEmails(getListIds().main);
  const optedOut = await readRetiredUnsubscribes();
  const all = await getUsersForAudience(supabase, process.env.AUDIENCE || "all", null);
  const missing = all.filter((u) => !onList.has(u.email.trim().toLowerCase()));
  const users = missing.filter((u) => !optedOut.has(u.email.trim().toLowerCase()));

  console.log(`On the list: ${onList.size}. In the audience: ${all.length}. To add: ${users.length}.`);
  console.log(`Left out (unsubscribed on a retired list): ${missing.length - users.length}.`);
  if (!process.argv.includes("--apply")) return console.log("Preview only. Nothing submitted.");

  let ok = 0;
  let skipped = 0;
  let failed = 0;
  for (const [i, user] of users.entries()) {
    for (let attempt = 1; ; attempt++) {
      const res = await fetch(`https://api.sendbyte.africa/v1/public/forms/${FORM_ID}/submit`, {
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
