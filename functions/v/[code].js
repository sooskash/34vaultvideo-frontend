// Cloudflare Pages Function — short share links: https://34vaultvideo.com/v/<code>?s=<source>
//
// • Link-preview bots (Discord, X, Telegram, iMessage, …) get a small HTML page with
//   Open Graph / Twitter card tags: title, length + tags, and the video thumbnail.
// • Real visitors are counted (source from ?s=, country from Cloudflare) and sent
//   straight to the watch page with a 302. Counting never delays the redirect.
// • Anything unknown or any error → the home page. It can never strand a visitor.

const API = "https://api.34vault.com";
const SITE = "https://34vaultvideo.com";
const BOT = /(discordbot|twitterbot|telegrambot|facebookexternalhit|facebot|slackbot|whatsapp|linkedinbot|embedly|redditbot|pinterest|iframely|skypeuripreview|vkshare|bitlybot|applebot|googlebot|bingbot|yandex|preview|bot\b|crawler|spider)/i;

const esc = (s) => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const decode = (s) => String(s || "")
  .replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
function fmtDur(sec) {
  sec = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
}
const cleanTitle = (t) => decode(t)
  .replace(/\[(?:no ?wm|4k|60 ?fps|1080p|720p|hd|uhd|pt ?br|eng?)\]/gi, "")
  .replace(/\s{2,}/g, " ").trim();

export async function onRequest(context) {
  const { request, params } = context;
  const home = Response.redirect(SITE + "/", 302);
  try {
    const code = String(params.code || "").toLowerCase();
    if (!/^[0-9a-z]{3,12}$/.test(code)) return home;
    const url = new URL(request.url);
    const source = (url.searchParams.get("s") || "direct").toLowerCase().slice(0, 24);
    const ua = request.headers.get("user-agent") || "";

    const r = await fetch(`${API}/api/v/${code}`, { cf: { cacheTtl: 300, cacheEverything: true } });
    if (!r.ok) return home;
    const v = (await r.json()).video;
    if (!v || !v.slug) return home;
    const watch = `${SITE}/watch.html?slug=${encodeURIComponent(v.slug)}`;

    if (!BOT.test(ua)) {
      context.waitUntil(fetch(`${API}/api/v/${code}/click`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source, country: (request.cf && request.cf.country) || null }),
      }).catch(() => {}));
      return new Response(null, { status: 302, headers: { location: watch, "cache-control": "no-store" } });
    }

    // ---- preview card for crawlers ----
    const title = cleanTitle(v.title) || "Video";
    const bits = [];
    if (v.duration) bits.push("▶ " + fmtDur(v.duration));
    const tagList = [...(v.artists || []).map((a) => "@" + decode(a)), ...(v.categories || []), ...(v.tags || [])]
      .map(decode).filter(Boolean).slice(0, 4);
    if (tagList.length) bits.push(tagList.join(", "));
    bits.push("Watch free in HD");
    const desc = bits.join(" · ");
    const thumb = /^https?:\/\//.test(v.thumbUrl || "") ? v.thumbUrl : "";
    const shortUrl = `${SITE}/v/${code}`;

    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(title)} · 34VaultVideo</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#e8b04a">
<meta name="rating" content="adult">
<link rel="canonical" href="${esc(watch)}">
<meta property="og:type" content="video.other">
<meta property="og:site_name" content="34VaultVideo">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(shortUrl)}">
${thumb ? `<meta property="og:image" content="${esc(thumb)}">\n<meta property="og:image:alt" content="${esc(title)}">` : ""}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
${thumb ? `<meta name="twitter:image" content="${esc(thumb)}">` : ""}
</head><body><h1>${esc(title)}</h1><p>${esc(desc)}</p><p><a href="${esc(watch)}">Watch on 34VaultVideo</a></p></body></html>`;
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  } catch (e) {
    return home;
  }
}
