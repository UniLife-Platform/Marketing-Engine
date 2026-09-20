/**
 * referralMilestoneCheck.js
 * ==========================================
 * Checks live referral count against the Unlock-the-Pot milestone table
 * and emails the founder/team ONLY when a new milestone has just been
 * crossed since the last check. Safe to run on a schedule (every 30-60
 * min) during the campaign window — it won't spam you every run.
 *
 * REQUIRES (add these if missing):
 *   npm install @supabase/supabase-js nodemailer
 *
 * ENV VARS (reuse what you already have + one new one):
 *   SUPABASE_URL                 (existing secret)
 *   SUPABASE_SERVICE_ROLE_KEY    (existing secret)
 *   EMAIL_USER / EMAIL_PASS      (existing secrets — used to SEND this alert)
 *   ALERT_EMAIL                  (NEW secret — who receives milestone alerts,
 *                                 e.g. your founder email + co-founder,
 *                                 comma-separated)
 *
 * SUPABASE SETUP NEEDED (run once in the SQL editor):
 *   1. A way to count verified referrals. Adjust COUNT_QUERY below to match
 *      your actual schema — this assumes a `referrals` table with a
 *      boolean `verified` column, one row per successful referral.
 *
 *   2. A tiny state table so the script remembers the last milestone it
 *      already alerted on:
 *
 *      create table if not exists campaign_state (
 *        key text primary key,
 *        value text
 *      );
 *
 * CUSTOMIZE:
 *   - MILESTONES array below is copied straight from your
 *     UniLife_Referral_Campaign_Summary doc. Update numbers here if the
 *     real campaign terms change.
 *   - referral count query — see fetchReferralCount() — adjust table/column
 *     names to match your actual Supabase schema.
 */

const { createClient } = require("@supabase/supabase-js");
const nodemailer = require("nodemailer");

// ==========================================
// CONFIG — edit this block to match your campaign + schema
// ==========================================
const MILESTONES = [
  { referrals: 100,   pool: 10000,  founderFunded: true  },
  { referrals: 250,   pool: 25000,  founderFunded: true  },
  { referrals: 500,   pool: 50000,  founderFunded: true  },
  { referrals: 1000,  pool: 100000, founderFunded: true  },
  { referrals: 2500,  pool: 150000, founderFunded: false },
  { referrals: 5000,  pool: 250000, founderFunded: false },
  { referrals: 7500,  pool: 300000, founderFunded: false },
  { referrals: 10000, pool: 400000, founderFunded: false },
  { referrals: 15000, pool: 500000, founderFunded: false },
];

const STATE_KEY = "referral_last_milestone"; // row key in campaign_state

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// ---- ADJUST THIS to your real schema ----
async function fetchReferralCount() {
  const { count, error } = await supabase
    .from("referrals")           // <-- change table name if different
    .select("*", { count: "exact", head: true })
    .eq("verified", true);       // <-- change column name if different

  if (error) throw new Error(`Supabase count query failed: ${error.message}`);
  return count || 0;
}

async function getLastAlertedMilestone() {
  const { data, error } = await supabase
    .from("campaign_state")
    .select("value")
    .eq("key", STATE_KEY)
    .maybeSingle();

  if (error) throw new Error(`Reading campaign_state failed: ${error.message}`);
  return data ? Number(data.value) : 0;
}

async function setLastAlertedMilestone(referrals) {
  const { error } = await supabase
    .from("campaign_state")
    .upsert({ key: STATE_KEY, value: String(referrals) });

  if (error) throw new Error(`Writing campaign_state failed: ${error.message}`);
}

function findCurrentTier(count) {
  let current = null;
  let next = null;
  for (const tier of MILESTONES) {
    if (count >= tier.referrals) current = tier;
    else { next = tier; break; }
  }
  return { current, next };
}

function buildEmailHtml({ count, current, next }) {
  const pct = next
    ? Math.min(100, Math.round((count / next.referrals) * 100))
    : 100;

  return `
  <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#131A33">
    <h2 style="margin:0 0 8px">🎉 New referral milestone unlocked!</h2>
    <p style="color:#5B6480;margin:0 0 20px">Unlock-the-Pot campaign — live update</p>

    <div style="background:#F6F8FE;border:1px solid #E6EAFB;border-radius:12px;padding:20px;margin-bottom:20px">
      <div style="font-size:13px;color:#7C88B8;font-weight:600;letter-spacing:.5px">VERIFIED REFERRALS</div>
      <div style="font-size:32px;font-weight:700;margin:4px 0 12px">${count.toLocaleString()}</div>
      <div style="font-size:15px">
        Milestone reached: <b>${current.referrals.toLocaleString()}</b> referrals →
        Prize pool now <b>₦${current.pool.toLocaleString()}</b>
        ${current.founderFunded ? "(founder-funded ✅)" : "(needs sponsor funding 🔓)"}
      </div>
    </div>

    ${next ? `
    <div style="background:#fff;border:1px solid #E6EAFB;border-radius:12px;padding:20px">
      <div style="font-size:13px;color:#7C88B8;font-weight:600;margin-bottom:8px">NEXT MILESTONE</div>
      <div style="font-size:14px;margin-bottom:10px">
        ${next.referrals.toLocaleString()} referrals → ₦${next.pool.toLocaleString()}
        ${next.founderFunded ? "" : " (sponsor-funded tier)"}
      </div>
      <div style="background:#E6EAFB;border-radius:8px;height:10px;overflow:hidden">
        <div style="background:#2F5CE8;height:10px;width:${pct}%"></div>
      </div>
      <div style="font-size:12px;color:#7C88B8;margin-top:6px">${pct}% of the way there (${(next.referrals - count).toLocaleString()} to go)</div>
    </div>
    ` : `<p><b>All milestones reached! 🏆</b> Max pool of ₦${current.pool.toLocaleString()} is live.</p>`}
  </div>`;
}

async function sendAlert(html, count) {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });

  const recipients = (process.env.ALERT_EMAIL || process.env.EMAIL_USER)
    .split(",")
    .map((s) => s.trim());

  await transporter.sendMail({
    from: process.env.EMAIL_USER,
    to: recipients,
    subject: `🚀 Referral milestone hit — ${count.toLocaleString()} verified referrals`,
    html,
  });
}

async function main() {
  const count = await fetchReferralCount();
  const { current, next } = findCurrentTier(count);

  if (!current) {
    console.log(`ℹ️  ${count} verified referrals — no milestone reached yet (first at 100).`);
    return;
  }

  const lastAlerted = await getLastAlertedMilestone();

  if (current.referrals <= lastAlerted) {
    console.log(`ℹ️  Current tier (${current.referrals}) already alerted. No new milestone. (count=${count})`);
    return;
  }

  console.log(`🎉 New milestone crossed: ${current.referrals} referrals (₦${current.pool}). Sending alert...`);
  const html = buildEmailHtml({ count, current, next });
  await sendAlert(html, count);
  await setLastAlertedMilestone(current.referrals);
  console.log("✅ Alert sent and state updated.");
}

main().catch((err) => {
  console.error("❌ referralMilestoneCheck failed:", err.message);
  process.exit(1);
});
