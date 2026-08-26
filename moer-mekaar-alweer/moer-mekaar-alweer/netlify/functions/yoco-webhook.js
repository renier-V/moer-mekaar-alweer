const { getStore } = require("@netlify/blobs");
const crypto = require("crypto");

function verifySignature(headers, rawBody, secret) {
  const id = headers["webhook-id"];
  const timestamp = headers["webhook-timestamp"];
  const signatureHeader = headers["webhook-signature"];
  if (!id || !timestamp || !signatureHeader) return false;

  // Replay protection: reject anything older than 3 minutes.
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (age > 180) return false;

  const signedContent = `${id}.${timestamp}.${rawBody}`;
  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = crypto
    .createHmac("sha256", secretBytes)
    .update(signedContent)
    .digest("base64");

  // signatureHeader can contain multiple space-separated "v1,<sig>" entries.
  return signatureHeader
    .split(" ")
    .some((part) => part.replace(/^v1,/, "") === expected);
};

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method not allowed" };
  }

  try {
    const rawBody = event.body;
    const headers = Object.fromEntries(
      Object.entries(event.headers).map(([k, v]) => [k.toLowerCase(), v])
    );

    const valid = verifySignature(headers, rawBody, process.env.YOCO_WEBHOOK_SECRET);
    if (!valid) {
      console.error("Invalid Yoco webhook signature - rejecting");
      return { statusCode: 401, body: "Invalid signature" };
    }

    const payload = JSON.parse(rawBody);

    if (payload.type === "payment.succeeded") {
      const orderId = payload.payload?.metadata?.orderId;
      if (orderId) {
        const store = getStore("mma-orders");
        const order = await store.get(orderId, { type: "json" });
        if (order) {
          order.status = "paid";
          order.paidAt = new Date().toISOString();
          order.yocoPaymentId = payload.payload?.id || null;
          await store.setJSON(orderId, order);
          console.log(`Order ${orderId} marked as paid`);
        } else {
          console.error(`Webhook for unknown orderId: ${orderId}`);
        }
      }
    }

    return { statusCode: 200, body: "OK" };
  } catch (err) {
    console.error("yoco-webhook error:", err);
    return { statusCode: 500, body: "Error" };
  }
};
