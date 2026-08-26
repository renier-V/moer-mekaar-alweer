const { getStore } = require("@netlify/blobs");

exports.handler = async () => {
  try {
    const store = getStore("moer-mekaar-alweer");
    const article = await store.get("latest-article", { type: "json" });

    if (!article) {
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          html: "<h1>Wag vir eerste artikel...</h1><p>Die eerste artikel word gegenereer sodra die skedule loop, of trigger dit self via /.netlify/functions/generate-now</p>",
          generatedAt: null,
        }),
      };
    }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(article),
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};
