// SendByte list helpers. Used by sync-list.js and send.js.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PAGE_SIZE = 100;

// The FIRST id in SENDBYTE_LIST_ID is the only list anyone is added to or
// emailed through. Ids after it are retired lists, kept only so that people
// who unsubscribed there stay unsubscribed (see readRetiredUnsubscribes).
function getListIds() {
  const [main, ...retired] = (process.env.SENDBYTE_LIST_ID || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (!main) throw new Error("SENDBYTE_LIST_ID is not set.");
  return { main, retired };
}

// SendByte unsubscribes are per list: leaving a retired list does not carry
// over to the main one, so those people have to be left out here.
async function readRetiredUnsubscribes() {
  const emails = new Set();
  for (const listId of getListIds().retired) {
    for (const email of await readListEmails(listId, "unsubscribed")) emails.add(email);
  }
  return emails;
}

// status: only return people with this status (default: everyone on the list).
async function readListEmails(listId, status = null) {
  const { SENDBYTE_API_KEY: key, SENDBYTE_BRAND_ID: brand } = process.env;
  if (!key || !brand) throw new Error("SENDBYTE_API_KEY and SENDBYTE_BRAND_ID must be set.");
  const base = `https://api.sendbyte.africa/v1/brands/${brand}/lists/${listId}/subscribers`;
  const filter = status ? `&status=${status}` : "";
  const seen = new Set();
  const emails = new Set();
  let offset = 0;

  // Ends when the reported total is reached, or on an empty page.
  for (;;) {
    let res;
    for (let attempt = 1; ; attempt++) {
      res = await fetch(`${base}?limit=${PAGE_SIZE}&offset=${offset}${filter}`, {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(60000),
      });
      if (res.status !== 429 || attempt >= 6) break;
      await sleep(attempt * 5000);
    }
    if (!res.ok) throw new Error(`Reading list failed: ${res.status} ${(await res.text()).slice(0, 300)}`);

    const body = await res.json();
    const rows = Array.isArray(body) ? body : body.data || body.subscribers || body.items;
    // Field names and counts only, never values, so no addresses end up in logs.
    const info =
      `top: ${Object.keys(body).slice(0, 10)}; row: ${Object.keys(rows?.[0] || {})}; ` +
      `total=${body.total} used=${body.used} cap=${body.cap}`;
    if (!Array.isArray(rows)) throw new Error(`Unexpected list response (${info}).`);

    const before = seen.size;
    rows.forEach((row) => {
      const email = row.email || row.subscriber?.email;
      if (!email) return;
      seen.add(email.trim().toLowerCase());
      if (!status || !row.status || row.status === status) emails.add(email.trim().toLowerCase());
    });
    offset += rows.length;

    const total = body.total ?? null;
    if (rows.length === 0 || (total !== null && offset >= total)) {
      // Stop on a partial read: people already on the list would be resubmitted.
      if (total !== null && seen.size < total) {
        throw new Error(`Read ${seen.size} of ${total} subscribers (${info}). Stopping.`);
      }
      return emails;
    }
    // A full page with nobody new means paging isn't working.
    if (seen.size === before) {
      throw new Error(`List paging stopped at ${seen.size} subscribers (${info}). Stopping.`);
    }
  }
}

module.exports = { getListIds, readListEmails, readRetiredUnsubscribes };
