# UniLife Marketing Engine

The email system behind UniLife. It reads the recipient list straight from
Supabase, renders a campaign's HTML, personalizes it per student, and sends it
through Gmail SMTP — either from your laptop with an interactive prompt, or
unattended from GitHub Actions.

Two things make it more than a for-loop over a mailing list:

- **It cannot double-email anyone.** Every real send is written to a ledger in
  Postgres. If a run crashes at recipient 200 of 450, re-running it picks up at
  201. Nobody in the first 200 gets a second copy.
- **It has one source of truth.** Audiences, templating, and inline images live
  in `emailUtils.js`. The CLI and the GitHub workflow both read from it, so the
  dropdown in the Actions tab can't drift away from what the code actually
  supports.

---

## Table of contents

- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Repo layout](#repo-layout)
- [The four concepts](#the-four-concepts)
- [Running it locally](#running-it-locally)
- [Running it from GitHub Actions](#running-it-from-github-actions)
- [Adding a new campaign](#adding-a-new-campaign)
- [Secrets and environment](#secrets-and-environment)
- [Database contract](#database-contract)
- [The referral milestone watcher](#the-referral-milestone-watcher)
- [Troubleshooting](#troubleshooting)
- [Known gaps](#known-gaps)

---

## Quick start

```bash
git clone https://github.com/UniLife-Platform/Marketing-Engine.git
cd Marketing-Engine
npm install

cp .env.example .env   # then fill it in — see "Secrets and environment"

node send.js           # interactive: pick a campaign, audience, and confirm
```

Your first run should target the `test` audience. It sends one email, to
`TEST_EMAIL`, and writes nothing to the send ledger.

---

## How it works

```mermaid
flowchart TD
    A["Trigger<br/>CLI · cron · Actions button"] --> B{"What are we sending?"}
    B -->|"CAMPAIGN=newMonth"| C["campaigns/newMonth/main.js<br/>reads its own index.html"]
    B -->|"TEMPLATE_FILE=x.html"| D["emails/x.html<br/>raw, ad-hoc"]
    C --> E["subject · html · text · attachments"]
    D --> E
    E --> F["getUsersForAudience()<br/>queries public.email_audience"]
    F --> G{"DRY_RUN?"}
    G -->|yes| H["audience forced to 'test'<br/>ledger bypassed"]
    G -->|no| I["read campaign_sends<br/>drop anyone already sent"]
    H --> J
    I --> J["Send loop<br/>10s gap between recipients"]
    J --> K["personalize() per recipient<br/>{{FIRST_NAME}} etc."]
    K --> L["nodemailer → Gmail SMTP<br/>pooled, 3 connections"]
    L --> M["write sent/failed<br/>to campaign_sends"]
    M --> J
```

The important detail is the **order** of the last two boxes. `send.js` records a
successful send *outside* the try/catch that wraps `sendMail`. If the ledger
write fails, the whole run stops. It fails closed — better to halt a campaign
than to lose track of who's been emailed and risk sending twice.

---

## Repo layout

```
marketing-engine/
├── send.js                       # the engine: CLI, router, send loop, ledger
├── emailUtils.js                 # audiences, templating, personalization, images
├── referralMilestoneCheck.js     # separate, standalone: referral tier alerts
│
├── campaigns/
│   ├── newMonth/
│   │   ├── main.js               # exports { subject, html, text, attachments }
│   │   └── index.html            # the template, colocated with its logic
│   ├── newYear/
│   ├── christmas/
│   ├── examPrep/                 # the only one with body imagery
│   ├── happySunday/
│   ├── oouChallenge/             # attaches a partner logo on top of UniLife's
│   └── update/
│
├── public/
│   ├── assets/                   # logos, attached inline via cid:
│   │   ├── UniLife.png           #   → cid:unilifeLogo, attached to EVERY send
│   │   └── OOU.png               #   → cid:oouLogo, oouChallenge only
│   └── images/                   # body screenshots (examPrep)
│
├── sql/
│   └── 001_campaign_sends.sql    # the idempotency ledger
│
└── .github/workflows/
    ├── run-campaign.yml          # remote control for send.js
    └── referral-milestone-check.yml
```

---

## The four concepts

### 1. Campaigns are folders

A campaign is `campaigns/<name>/` containing a `main.js` that exports four
things:

```js
module.exports = { subject, html, text, attachments };
```

`main.js` reads its own `index.html` sitting next to it, and resolves anything
that's the same for every recipient — the month name, the year — once at module
load. Anything *per-recipient* stays as a `{{PLACEHOLDER}}` for the send loop.

There's also a legacy **raw template** path: a standalone `.html` in an
`/emails` folder, sent as-is with a subject you supply. It's for one-offs not
worth a folder. Note that `/emails` isn't currently in the repo, so this path
will fail until you create it — see [Known gaps](#known-gaps).

### 2. Audiences are one object

All of them live in `AUDIENCES` in `emailUtils.js`:

| Audience | Who it hits |
|---|---|
| `test` | Just `TEST_EMAIL`. Never written to the ledger. |
| `all` | Everyone in the view — confirmed **and** unconfirmed. |
| `confirmed` | `email_confirmed = true`. The safe list. |
| `unconfirmed` | Only unverified emails — for "please confirm" nudges. |
| `specific_uni` | One school. Partial match, so `Olabisi` finds OOU. |
| `dormant` | `last_seen` older than 30 days. |

> **About `all`:** roughly 361 of ~450 users have never confirmed their email.
> Sending to `all` carries real bounce and spam-complaint risk on every blast,
> and Gmail notices. `confirmed` exists for when you want deliverability;
> `unconfirmed` exists for when you want to fix the problem.

To add an audience, add one entry to `AUDIENCES`. It takes the base query (already
filtered for banned users and null emails) and returns it with your filter on
top. The CLI picks it up automatically via `AUDIENCE_NAMES`. The workflow
dropdown needs one line added by hand.

### 3. Personalization is four placeholders

`personalize()` runs on the subject, the HTML, and the plain-text part of every
individual email:

| Placeholder | Becomes |
|---|---|
| `{{FIRST_NAME}}` | First word of `full_name`, else `username`, else `Student` |
| `{{MONTH_NAME}}` | `October` |
| `{{MONTH_UPPER}}` | `OCTOBER` |
| `{{YEAR}}` | `2026` |

Images are attached by CID, not hotlinked — Gmail and Outlook strip or
proxy remote images, so `<img src="cid:unilifeLogo">` resolves against an
attachment instead. The UniLife logo is attached to every send automatically;
a campaign only declares the extras it needs.

### 4. The send ledger is what makes re-running safe

Every real send writes to `public.campaign_sends`, keyed on
`(campaign_key, user_id)`.

- **Same key** → everyone already marked `sent` is skipped. This is how you
  resume a crashed run.
- **New key** → a fresh send to the whole audience.

The default key is `<campaign>-YYYY-MM-DD` in Lagos time, so two sends of
`newMonth` on the same day are treated as the same send, and the same campaign
next month is a new one. You can override it whenever that default is wrong —
say you genuinely want to re-send today.

Test and dry-run sends skip the ledger entirely, so previewing to yourself never
burns a key.

---

## Running it locally

```bash
node send.js
```

You get a prompt chain: campaign → subject (pre-filled with the campaign's own)
→ audience → university if relevant → campaign key → a confirmation you have to
actively say yes to. The default on that last one is **no**.

For `specific_uni`, the CLI fetches a live breakdown and shows each school with
its recipient count, so you pick from what actually exists rather than guessing
at spelling.

You can also drive it non-interactively, which is exactly what CI does:

```bash
CAMPAIGN=newMonth AUDIENCE=confirmed node send.js
CAMPAIGN=examPrep AUDIENCE=specific_uni UNIVERSITY="Olabisi" node send.js
DRY_RUN=true CAMPAIGN=christmas node send.js        # forces audience=test
CAMPAIGN=newMonth CAMPAIGN_KEY=newMonth-oct-retry node send.js   # resume
```

Setting `CAMPAIGN` or `TEMPLATE_FILE` is what switches it out of interactive
mode. If neither is set it opens the prompt — which is why CI must always
provide one, or the job hangs on a runner with no terminal.

**Timing:** there's a 10-second pause between recipients to stay under Gmail's
rate limits. 450 recipients is about 75 minutes. That's deliberate, but it means
a full blast is not a thing you start and then close your laptop on — run it
from Actions instead.

---

## Running it from GitHub Actions

**Actions → Deploy Automated UniLife Campaigns → Run workflow.**

| Input | Does what |
|---|---|
| `campaign` | Dropdown. A folder name, or `auto` / `other` / `template`. |
| `audience` | Dropdown. All six from `emailUtils.js`. |
| `dry_run` | Checkbox. Stop after the test email; never reach the send job. |
| `university` | Only read when `audience = specific_uni`. |
| `campaign_key` | Blank = the period default. Set it to resume, or to force a re-send. |
| `subject` | Override the subject. Blank keeps the campaign's own. |
| `campaign_other` | Folder name, when `campaign = other`. |
| `template_file` | File in `/emails`, when `campaign = template`. |

The first three are what you touch on a normal run; the rest are exceptions,
which is why they're ordered that way in the form. Eight inputs against
GitHub's limit of ten, so there are two slots left.

### The campaign dropdown

`campaign` is a `type: choice`, so it renders as a real dropdown rather than a
text box you have to spell correctly. Three of its values are modes, not
folders:

- **`auto`** — route by today's Lagos date (the scheduled behaviour).
- **`other`** — a folder that exists but isn't in the list yet; name it in
  `campaign_other`.
- **`template`** — a raw `.html` from `/emails`; name it in `template_file`.

The trade-off with a dropdown is that it's a static list, so a new campaign
folder is invisible in the UI until someone edits the workflow. Two things blunt
that: `other` means a missing entry is an annoyance rather than a blocker, and
the `route` step diffs `/campaigns` against the dropdown on every run and emits
a warning naming any folder that's missing. It can't rot silently.

### One-time setup: the approval gate

The `send` job is pinned to a GitHub Environment named `production`. **Create it
and add required reviewers** — Settings → Environments → New environment →
`production` → tick *Required reviewers*. Until you do, the environment resolves
as unprotected and the send job runs with no gate at all, which removes the
entire point of the two-stage design.

### How a run unfolds

**Stage 1 — `preview`** always runs, and does four things:

1. Routes to a campaign and picks the send-log key.
2. Validates everything a send would otherwise only discover mid-flight: that
   the campaign folder exists, that the audience is one `emailUtils.js` actually
   implements, and that `specific_uni` came with a university.
3. Resolves the **real** audience against Supabase and writes the numbers to the
   job summary — total size, how many are already marked sent under this key, and
   how many would actually be emailed, with a time estimate.
4. Sends one test email to `TEST_EMAIL` with `DRY_RUN=true`, which forces the
   test-only audience and bypasses the ledger, so a preview never burns a key.

**Stage 2 — `send`** then waits on a human. It's skipped entirely when
`dry_run` is on, when the audience is `test`, or when the preview found nobody
left to email under that key.

The split matters: the test email tells you *what* goes out, the summary tells
you *who and how many*. You need both before approving. Approving on the test
email alone is approving blind — it looks identical whether the real audience is
6 people or 450.

### The date router

With `campaign` left blank, it picks by the Lagos date: Dec 25 → `christmas`,
Jan 1 → `newYear`, any other 1st → `newMonth`. Anything else **fails** rather
than guessing. Keys are fixed per period (`newMonth-2026-10`, not a bare date),
so re-running a month later resumes that period instead of re-sending it.

Lagos time rather than UTC, matching `send.js`'s own default key — under UTC, a
manual run at 00:30 Lagos on the 1st is still 23:30 UTC on the 31st, and the
router would have refused.

### What you get back

Two job summaries: the plan before, the result after. The full send log is
uploaded as a build artifact, kept 30 days. If the send fails partway, the
summary names the exact `campaign_key` to re-run with to resume.

---

## Adding a new campaign

1. `mkdir campaigns/blackFriday`
2. Write `campaigns/blackFriday/index.html`. Use `{{FIRST_NAME}}` wherever you
   want the student's name, and `<img src="cid:unilifeLogo">` for the logo.
3. Copy `campaigns/christmas/main.js` as your starting point — it's the simplest
   one — and change the subject.
4. Preview it: `DRY_RUN=true CAMPAIGN=blackFriday node send.js`
5. Add `blackFriday` to the `campaign` dropdown options in
   `.github/workflows/run-campaign.yml`.

Until you do step 5 you can still send it — pick `campaign = other` and type
the folder name into `campaign_other`. The workflow will warn on every run that
the folder is missing from the dropdown, so it won't be forgotten quietly.

If your campaign needs extra images, copy the `examPrep` pattern: put files in
`public/images/`, build the attachment list with a `fs.existsSync` filter so a
missing file degrades to a broken `<img>` instead of crashing the send.

---

## Secrets and environment

Same names locally (`.env`, loaded by dotenvx) and in GitHub (**Settings →
Secrets and variables → Actions**).

| Name | Required | What it is |
|---|---|---|
| `SUPABASE_URL` | yes | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Service role key. Bypasses RLS — never ship this to a client. |
| `EMAIL_USER` | yes | The Gmail account that sends |
| `EMAIL_PASS` | yes | A Gmail **app password**, not the account password |
| `TEST_EMAIL` | strongly | Where test and dry-run sends go. Falls back to `EMAIL_USER`. |
| `ALERT_EMAIL` | referral only | Comma-separated list for milestone alerts |

Both workflows now check these before doing anything, so a missing secret fails
in ten seconds with a clear message instead of surfacing as an opaque fetch
error partway through a send.

> **Gmail sending limits:** a free Gmail account allows roughly 500 recipients a
> day; Workspace is around 2,000. At ~450 users you're close enough to the free
> ceiling that a `christmas` send plus a `test` batch on the same day could clip
> it. See [Known gaps](#known-gaps).

---

### SendByte lists

Campaigns are sent through SendByte using **one list**: the first id in
`SENDBYTE_LIST_ID`. `send.js` adds any missing recipients to it before sending.
To add everyone ahead of time, run the **Sync users to SendByte list** workflow
(it only counts unless you tick `apply`).

Any further ids (`mainListId,oldListId`) are retired lists. Nobody is added to
them or emailed through them. Keep the id there and keep the list in SendByte:
unsubscribes are per list, so the old list is how the code knows who opted out.

`SENDBYTE_TEST_LIST_ID` is separate and only used for test emails.

## Database contract

The engine expects two objects in `public`.

### `campaign_sends` (table)

The ledger. DDL is in [`sql/001_campaign_sends.sql`](sql/001_campaign_sends.sql)
— run it once in the Supabase SQL editor.

### `email_audience` (view)

The recipient list. A view rather than a table because email-confirmation status
lives in `auth.users`, not `profiles`, so it has to be joined in. The view is
expected to already exclude banned/restricted users and anyone with no email —
every audience filter just adds its own condition on top.

Required columns:

| Column | Type | Used by |
|---|---|---|
| `id` | uuid | The ledger's `user_id` |
| `email` | text | Recipient address |
| `full_name` | text | `{{FIRST_NAME}}`, first word |
| `username` | text | `{{FIRST_NAME}}` fallback |
| `email_confirmed` | boolean | `confirmed` / `unconfirmed` |
| `effective_university` | text | `specific_uni`. Null = "Unknown / not set" |
| `last_seen` | timestamptz | `dormant` |

The view's DDL isn't in this repo and hasn't been reconstructed, because guessing
at your `profiles`/`auth` schema and running `create or replace view` could
silently change who gets emailed. Write it against your real tables and commit it
as `sql/002_email_audience_view.sql`.

> On `effective_university`: profiles that never had a university set can't be
> recovered. `universities.matric_pattern` is unset everywhere and
> `verification_submissions` is empty, so matric-number matching is a dead end.
> Those rows surface as an explicit "Unknown / not set" bucket you can
> deliberately target or skip, rather than being quietly defaulted to OOU.

---

## The referral milestone watcher

Separate from campaigns. `referralMilestoneCheck.js` polls the verified referral
count, compares it against the Unlock-the-Pot tier table, and emails
`ALERT_EMAIL` **only when a new tier has just been crossed**. It remembers the
last tier it alerted on in `public.campaign_state`, so running it every half hour
doesn't spam you.

It needs one small table:

```sql
create table if not exists public.campaign_state (
  key text primary key,
  value text
);
```

Scheduled every 30 minutes through Oct 8–21. Manual runs support a `dry_run`
input that reports the current count and last-alerted tier without emailing
anyone or writing state.

Two things in this script are still marked to verify against your real schema:
`fetchReferralCount()` assumes a `referrals` table with a boolean `verified`
column, and the `MILESTONES` array is copied from the campaign summary doc.

---

## Troubleshooting

**The Actions job hangs forever with no output.**
`send.js` fell through to its interactive prompt because neither `CAMPAIGN` nor
`TEMPLATE_FILE` was set — an empty string counts as unset. The workflow now
guarantees exactly one is non-empty, but this is what it looks like if it slips.

**"Could not write to campaign_sends … Stopping so nobody gets a duplicate."**
Working as designed. The ledger write failed, so it halted rather than risk
double-sending. Fix the database issue, then re-run with the **same**
`campaign_key` — everyone already delivered is skipped.

**"No valid recipients identified. Aborting."**
The audience resolved to zero. The preview job's summary shows the live counts. Common
cause: a `specific_uni` string that doesn't match anything.

**"Invalid login" from Gmail.**
`EMAIL_PASS` needs to be an app password with 2FA enabled on the account, not the
account password.

**Images don't render in Gmail.**
Check the `cid:` in the HTML matches the `cid` in the attachment list, and that
the file exists in `public/assets` or `public/images`. `examPrep` logs a warning
and skips missing files rather than failing.

**The referral watcher used to crash every run.**
It was invoked as `node campaigns/referralMilestoneCheck.js`; the script is at
the repo root. Fixed.

---

## Known gaps

Honest list of what's missing, roughly in the order worth fixing:

1. **No unsubscribe link.** Not in any template, and no `List-Unsubscribe`
   header. This is a legal exposure under CAN-SPAM/GDPR and the single biggest
   reason Gmail would start classifying UniLife mail as spam.
2. **Gmail SMTP is the wrong transport at this size.** ~450 recipients against a
   ~500/day free-tier ceiling, no bounce handling, no open/click data, and the
   whole operation depends on one consumer account not getting flagged.
3. **`sql/002_email_audience_view.sql` is missing.** The view everything depends
   on exists only in your Supabase project. If it's ever dropped, nothing here
   can be rebuilt from the repo.
4. **The `/emails` folder doesn't exist**, so the ad-hoc `template_file` path
   fails. Either recreate the folder or drop the input.
5. **`rateLimitMs` isn't configurable from outside.** `sendCampaign` accepts it
   but `runNonInteractive` never passes it, so it's pinned at 10s with no way to
   speed up a small send.
6. **Failed rows are never retried automatically.** A `failed` row means the next
   run *will* pick them up — but only if you remember to re-run with the same key.
7. **The `production` environment must exist with required reviewers**, or the
   approval gate silently does nothing. Nothing in the repo can enforce this —
   it's a GitHub setting. Check it now if you haven't.