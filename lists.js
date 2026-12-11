// Reads who is already on a SendByte list. Used by sync-list.js and send.js.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function readListEmails(listId) {
  const { SENDBYTE_API_KEY: key, SENDBYTE_BRAND_ID: brand } = process.env;
  if (!key || !brand) throw new Error("SENDBYTE_API_KEY and SENDBYTE_BRAND_ID must be set.");
  const base = `https://api.sendbyte.africa/v1/brands/${brand}/lists/${listId}/subscribers`;
  const emails = new Set();
  let query = "?limit=100&offset=0";
  let offset = 0;
  let fields = "";

  for (let page = 1; page <= 100; page++) {
    let res;
    for (let attempt = 1; ; attempt++) {
      res = await fetch(base + query, { headers: { Authorization: `Bearer ${key}` } });
      if (res.status !== 429 || attempt >= 6) break;
      await sleep(attempt * 5000);
    }
    if (!res.ok) throw new Error(`Reading list failed: ${res.status} ${(await res.text()).slice(0, 300)}`);

    const body = await res.json();
    const rows = Array.isArray(body) ? body : body.data || body.subscribers || body.items;
    // Field names only, never values, so no addresses end up in logs.
    fields = `top: ${Object.keys(body).slice(0, 10)}; row: ${Object.keys(rows?.[0] || {})}`;
    if (!Array.isArray(rows)) throw new Error(`Unexpected list response (${fields}).`);

    // Counts only, safe to log.
    fields += `; total=${body.total} used=${body.used} cap=${body.cap}`;

    const before = emails.size;
    rows.forEach((row) => {
      const email = row.email || row.subscriber?.email;
      if (email) emails.add(email.trim().toLowerCase());
    });
    offset += rows.length;
    if (emails.size === before || offset >= (body.total ?? Infinity)) break;
    query = `?limit=100&offset=${offset}`;
  }

  // Stop unless the whole list was read: a partial read would cause duplicates.
  const expected = Number(process.env.LIST1_COUNT || 499);
  if (emails.size !== expected) {
    throw new Error(`Read ${emails.size} of ${expected} subscribers from list 1 (${fields}). Stopping.`);
  }
  return emails;
}

module.exports = { readListEmails };
