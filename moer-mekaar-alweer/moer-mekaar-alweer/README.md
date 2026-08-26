# Moer Mekaar Alweer — Outomatiese MMA Nuus

A fully automated Afrikaans MMA news site. Once a day, a scheduled function
pulls the latest news + fight results from several MMA outlets, has Claude
write one Afrikaans article crediting every source, and stores it. The
homepage always shows the latest one.

## What's in here
- `public/index.html` — the site (fight-poster styled, single page)
- `netlify/functions/generate-article.js` — the daily automated job (runs 05:00 UTC / ~07:00 SAST — edit the cron string at the bottom of the file to change the time)
- `netlify/functions/generate-now.js` — same job, but callable manually for testing
- `netlify/functions/get-latest.js` — serves the latest stored article to the homepage

## Shop (Yoco payments)
`public/winkel.html` is the merch shop — customers pick items, choose pickup
(free) or courier (flat R99, edit `SHIPPING_RATES` in `create-checkout.js`
to change), and pay via Yoco.
Flow: `create-checkout.js` creates the Yoco checkout + stores the pending
order in Blobs → customer pays on Yoco's page → `yoco-webhook.js` receives
confirmation and marks the order paid → you view paid orders at
`/.netlify/functions/get-orders?key=YOUR_ADMIN_KEY` and place them with Shen
Sports yourself.

Before it works you need, in Netlify env vars:
- `YOCO_SECRET_KEY` — from Yoco dashboard → Sales → Payment Gateway (use the
  `sk_test_...` one first to test with no real money moving)
- `YOCO_WEBHOOK_SECRET` — after deploying, register a webhook in the Yoco
  dashboard pointing to `https://yoursite.netlify.app/.netlify/functions/yoco-webhook`,
  subscribed to `payment.succeeded`. Yoco gives you a `whsec_...` secret — add it here.
- `SITE_URL` — your live Netlify URL, e.g. `https://moer-mekaar-alweer.netlify.app`
- `ADMIN_KEY` — any password you make up, used to view orders

Edit the `PRODUCTS` array near the top of `winkel.html`'s `<script>` with your
real Shen Sports items, instructor prices (in cents, so R450 = 45000), and
sizes. Edit `SHIPPING_RATES` in `create-checkout.js` to match your real
courier cost.

**Test it safely:** with the `sk_test_...` key, Yoco processes fake payments
(use their test card numbers from the dashboard) so you can go through a full
order without spending real money.

## Setup (about 10 minutes)

1. **Push this to GitHub**
   Create a new repo, push this whole folder to it.

2. **Connect it to Netlify**
   In Netlify: "Add new site" → "Import an existing project" → pick the repo.
   Build settings are already set via `netlify.toml` — no changes needed.

3. **Add your Anthropic API key**
   In Netlify: Site settings → Environment variables → add
   `ANTHROPIC_API_KEY` with your key from console.anthropic.com.
   (This is what pays for and powers the daily article — keep it secret.)

4. **Enable Blobs**
   Netlify Blobs (used to store the daily article) is automatic on all
   sites — no setup needed, it just works once deployed.

5. **Deploy**
   Netlify will build automatically. Once live, visit:
   `https://yoursite.netlify.app/.netlify/functions/generate-now`
   This manually triggers the first article so you don't have to wait for
   the 05:00 UTC cron. Refresh the homepage after — it should appear.

6. **Custom domain (optional)**
   Site settings → Domain management → add your domain once you've
   registered one for Moer Mekaar Alweer.

## Adjusting the news sources
Edit the `FEEDS` array at the top of `generate-article.js` (and mirror the
change in `generate-now.js`). RSS feed URLs change over time — if an outlet
stops appearing, check whether their feed URL moved.

## Adjusting the schedule
The cron string `"0 5 * * *"` at the bottom of `generate-article.js` controls
timing (UTC). E.g. `"0 4 * * *"` = 06:00 SAST. Netlify's scheduled functions
use standard cron syntax.

## Copyright note
The prompt explicitly instructs Claude to summarize in its own words and
credit + link every source — never to copy article text. Keep it that way;
republishing outlets' original writing verbatim (even with credit) is a
copyright problem. Fight results themselves (who won, how, when) are facts
and are safe to state directly.
