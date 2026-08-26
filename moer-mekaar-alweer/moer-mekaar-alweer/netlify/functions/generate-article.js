const { schedule } = require("@netlify/functions");
const { getStore } = require("@netlify/blobs");
const Anthropic = require("@anthropic-ai/sdk");
const Parser = require("rss-parser");

// Add/remove/adjust feeds here. Verify these URLs still work periodically -
// outlets change their RSS paths without warning.
const FEEDS = [
  { name: "MMA Fighting", url: "https://www.mmafighting.com/rss/current" },
  { name: "MMA Junkie", url: "https://mmajunkie.usatoday.com/feed" },
  { name: "Bloody Elbow", url: "https://www.bloodyelbow.com/rss/current" },
  { name: "BJPenn.com", url: "https://www.bjpenn.com/feed/" },
  { name: "Sherdog", url: "https://www.sherdog.com/rss/news.xml" },
];

async function fetchAllFeeds() {
  const parser = new Parser();
  const items = [];
  for (const feed of FEEDS) {
    try {
      const parsed = await parser.parseURL(feed.url);
      for (const item of parsed.items.slice(0, 8)) {
        items.push({
          source: feed.name,
          title: item.title,
          link: item.link,
          summary: (item.contentSnippet || "").slice(0, 400),
          pubDate: item.pubDate,
        });
      }
    } catch (err) {
      console.error(`Failed to fetch ${feed.name}:`, err.message);
    }
  }
  return items;
}

async function generateArticle(items) {
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const itemsText = items
    .map(
      (it, i) =>
        `[${i + 1}] Bron: ${it.source} | Titel: ${it.title} | Opsomming: ${it.summary} | Skakel: ${it.link}`
    )
    .join("\n");

  const prompt = `Jy is die redakteur van Moer Mekaar Alweer, 'n Afrikaanse MMA-nuusrubriek. Hier is 'n lys nuusitems en gevegsresultate wat vandag ingesamel is van verskeie bronne:

${itemsText}

Skryf EEN saamgestelde artikel in Afrikaans (nie Engels nie) wat:
- Begin met 'n pakkende opskrif
- Die belangrikste MMA-nuus van vandag opsom in jou eie woorde (nie direkte aanhalings uit die bronne nie)
- Gevegsresultate duidelik uitlig indien teenwoordig
- Aan die einde van ELKE nuusitem die bron krediteer met 'n skakel, byvoorbeeld: (Bron: MMA Fighting - [skakel])
- Georganiseer is in duidelike afdelings met sub-opskrifte
- 'n Professionele, geesdriftige toon het wat pas by 'n mengelvegsport-publikasie

Formateer die output as skoon HTML (gebruik <h1>, <h2>, <p>, <a href> tags). Moenie enige teks buite die HTML gee nie - geen inleiding, geen verduideliking nie, net die HTML artikel self.`;

  const response = await anthropic.messages.create({
    model: "claude-sonnet-5",
    max_tokens: 4000,
    messages: [{ role: "user", content: prompt }],
  });

  return response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

const handler = async () => {
  try {
    const items = await fetchAllFeeds();
    if (items.length === 0) {
      console.error("No items fetched from any feed - skipping generation");
      return { statusCode: 200, body: "No items fetched" };
    }

    const articleHtml = await generateArticle(items);

    const store = getStore("moer-mekaar-alweer");
    await store.setJSON("latest-article", {
      html: articleHtml,
      generatedAt: new Date().toISOString(),
      sourceCount: items.length,
    });

    console.log(`Article generated from ${items.length} source items`);
    return { statusCode: 200, body: "OK" };
  } catch (err) {
    console.error("Failed to generate article:", err);
    return { statusCode: 500, body: err.message };
  }
};

// Runs daily at 05:00 UTC (~07:00 SAST) - adjust the cron string to taste.
module.exports.handler = schedule("0 5 * * *", handler);
