const { getStore } = require("@netlify/blobs");

// Visit /.netlify/functions/get-orders?key=YOUR_ADMIN_KEY to see paid orders
// you still need to place with Shen Sports and fulfill.
exports.handler = async (event) => {
  const key = event.queryStringParameters?.key;
  if (!process.env.ADMIN_KEY || key !== process.env.ADMIN_KEY) {
    return { statusCode: 401, body: "Unauthorized" };
  }

  try {
    const store = getStore("mma-orders");
    const { blobs } = await store.list();

    const orders = [];
    for (const blob of blobs) {
      const order = await store.get(blob.key, { type: "json" });
      if (order) orders.push(order);
    }

    orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const paid = orders.filter((o) => o.status === "paid");
    const pending = orders.filter((o) => o.status === "pending");

    const rows = (list) =>
      list
        .map(
          (o) => `
        <tr>
          <td>${o.status === "paid" ? "✅" : "⏳"}</td>
          <td>${new Date(o.createdAt).toLocaleString("af-ZA")}</td>
          <td>${o.customer.name}<br><small>${o.customer.email} · ${o.customer.phone}</small></td>
          <td>${o.items.map((it) => `${it.quantity}x ${it.name}${it.size ? " (" + it.size + ")" : ""}`).join("<br>")}</td>
          <td>R${(o.amountCents / 100).toFixed(2)}</td>
          <td>${o.customer.notes || ""}</td>
        </tr>`
        )
        .join("");

    const html = `<!DOCTYPE html>
<html lang="af"><head><meta charset="UTF-8"><title>Bestellings — Moer Mekaar Alweer</title>
<style>
  body { font-family: system-ui, sans-serif; background: #151412; color: #ECE6D8; padding: 24px; }
  h1 { color: #D9A441; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 40px; }
  td, th { text-align: left; padding: 10px; border-bottom: 1px solid #4A4744; vertical-align: top; }
  th { color: #D9A441; text-transform: uppercase; font-size: 0.75rem; }
</style></head>
<body>
  <h1>Betaalde bestellings (plaas by Shen Sports)</h1>
  <table>
    <tr><th></th><th>Datum</th><th>Kliënt</th><th>Items</th><th>Bedrag</th><th>Notas</th></tr>
    ${rows(paid) || "<tr><td colspan='6'>Geen betaalde bestellings nog nie.</td></tr>"}
  </table>
  <h1>Onvoltooide / hangende</h1>
  <table>
    <tr><th></th><th>Datum</th><th>Kliënt</th><th>Items</th><th>Bedrag</th><th>Notas</th></tr>
    ${rows(pending) || "<tr><td colspan='6'>Geen hangende bestellings nie.</td></tr>"}
  </table>
</body></html>`;

    return {
      statusCode: 200,
      headers: { "Content-Type": "text/html" },
      body: html,
    };
  } catch (err) {
    return { statusCode: 500, body: err.message };
  }
};
