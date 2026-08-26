const { getStore } = require("@netlify/blobs");
const { randomUUID } = require("crypto");

// SITE_URL should be your live Netlify URL (or custom domain later),
// e.g. https://moer-mekaar-alweer.netlify.app - set as an env var.
const SITE_URL = process.env.SITE_URL || "";

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method not allowed" };
  }

  try {
    const body = JSON.parse(event.body);
    const { items, customer, shippingMethod } = body;
    // items: [{ name, size, quantity, priceCents }]
    // customer: { name, email, phone, notes, address }
    // shippingMethod: "pickup" | "courier"

    if (!items || items.length === 0) {
      return { statusCode: 400, body: JSON.stringify({ error: "Mandjie is leeg" }) };
    }
    if (!customer || !customer.name || !customer.email || !customer.phone) {
      return { statusCode: 400, body: JSON.stringify({ error: "Kontakbesonderhede ontbreek" }) };
    }

    // Shipping/handling rates in cents. Adjust to match your real courier
    // cost - this is a flat placeholder rate.
    const SHIPPING_RATES = {
      pickup: 0,
      courier: 9900, // R99 flat rate courier
    };

    if (shippingMethod === "courier" && (!customer.address || !customer.address.trim())) {
      return { statusCode: 400, body: JSON.stringify({ error: "Afleweringsadres ontbreek" }) };
    }

    const shippingCents = SHIPPING_RATES[shippingMethod];
    if (shippingCents === undefined) {
      return { statusCode: 400, body: JSON.stringify({ error: "Ongeldige afleweringsmetode" }) };
    }

    const itemsCents = items.reduce(
      (sum, it) => sum + it.priceCents * it.quantity,
      0
    );
    const amountCents = itemsCents + shippingCents;

    if (amountCents < 200) {
      // Yoco's minimum is R2
      return { statusCode: 400, body: JSON.stringify({ error: "Bedrag te klein" }) };
    }

    const orderId = randomUUID();

    // Store the pending order BEFORE creating the checkout, so the webhook
    // has something to mark as paid when it comes back.
    const store = getStore("mma-orders");
    await store.setJSON(orderId, {
      orderId,
      items,
      customer,
      shippingMethod,
      shippingCents,
      amountCents,
      status: "pending",
      createdAt: new Date().toISOString(),
    });

    const yocoRes = await fetch("https://payments.yoco.com/api/checkouts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.YOCO_SECRET_KEY}`,
      },
      body: JSON.stringify({
        amount: amountCents,
        currency: "ZAR",
        successUrl: `${SITE_URL}/besteld.html?order=${orderId}`,
        cancelUrl: `${SITE_URL}/winkel.html?cancelled=1`,
        failureUrl: `${SITE_URL}/winkel.html?failed=1`,
        metadata: { orderId },
        lineItems: [
          ...items.map((it) => ({
            displayName: it.size ? `${it.name} (${it.size})` : it.name,
            quantity: it.quantity,
            pricingDetails: { price: it.priceCents },
          })),
          {
            displayName:
              shippingMethod === "pickup"
                ? "Kollektering by gym (gratis)"
                : "Aflewering (koerier)",
            quantity: 1,
            pricingDetails: { price: shippingCents },
          },
        ],
      }),
    });

    const yocoData = await yocoRes.json();

    if (!yocoRes.ok) {
      console.error("Yoco checkout creation failed:", yocoData);
      return { statusCode: 502, body: JSON.stringify({ error: "Betaalproses kon nie begin nie" }) };
    }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ redirectUrl: yocoData.redirectUrl, orderId }),
    };
  } catch (err) {
    console.error("create-checkout error:", err);
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};
