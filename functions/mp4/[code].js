// Cloudflare Pages Function — direct MP4 URL for a video, keyed by short code.
//   https://34vaultvideo.com/mp4/<code>.mp4  (or /mp4/<code>)
//
// Takes the short code from a /v/<code> link, looks up the source URL via the API,
// resolves the rule34video.com CDN MP4, and streams it back with Content-Type: video/mp4.
// Range requests are forwarded so ChatGPT / curl / anything can seek.

const API = "https://api.34vault.com";
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36";

const DIRECT_EXTRACTORS = [
  /\bvideo_url\s*[:=]\s*['"](?!function)(https?:\/\/[^'"]+)['"]/i,
  /\bvideo_url=([^&'">\s]+)/i,
  /["'](https?:\/\/[^"'\s]*rule34video\.com\/get_file\/[^"'\s]+?\.mp4[^"'\s]*)["']/i,
  /["'](https?:\/\/[^"'\s]+\.mp4(?:\?[^"'\s]*)?)["']/i,
];

function cleanSrc(raw) {
  let s = raw.replace(/\\\//g, "/").replace(/&amp;/g, "&");
  if (s.includes("%3A") || s.includes("%2F")) { try { s = decodeURIComponent(s); } catch {} }
  return s.trim();
}

async function resolveMp4(sourceUrl) {
  const r = await fetch(sourceUrl, {
    headers: {
      "User-Agent": BROWSER_UA,
      "Referer": "https://rule34video.com/",
      "Accept-Language": "en-US,en;q=0.9",
    },
  });
  if (!r.ok) return null;
  const html = await r.text();
  // Prefer 720p when the id is known, otherwise take the first match.
  const id = (sourceUrl.match(/\/video\/(\d+)\//) || [])[1];
  const candidates = [];
  for (const re of DIRECT_EXTRACTORS) {
    const matches = html.matchAll(new RegExp(re.source, re.flags + "g"));
    for (const m of matches) {
      const src = cleanSrc(m[1] || "");
      if (!/^https?:\/\/[^"'\s]+?\.mp4/i.test(src) && !/\/get_file\//i.test(src)) continue;
      if (id && !src.includes(`/${id}/`)) continue; // skip preview thumbs from other videos
      const h = parseInt((src.match(/_(\d{3,4})p?\.mp4/i) || [])[1] || "0", 10);
      candidates.push({ h, src });
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.h - a.h);
  const best = candidates.find((c) => c.h <= 720) || candidates[candidates.length - 1];
  return best.src;
}

export async function onRequest(context) {
  const { request, params } = context;
  try {
    // Strip .mp4 if present so /mp4/<code>.mp4 and /mp4/<code> both work.
    const code = String(params.code || "").toLowerCase().replace(/\.mp4$/, "");
    if (!/^[0-9a-z]{3,12}$/.test(code)) return new Response("Bad code", { status: 400 });

    // Ask API for the video (reuses the same short-code lookup as /v/<code>)
    const meta = await fetch(`${API}/api/v/${code}`, { cf: { cacheTtl: 300, cacheEverything: true } });
    if (!meta.ok) return new Response("Not found", { status: 404 });
    const m = await meta.json();
    const v = m.video;
    if (!v) return new Response("Not found", { status: 404 });

    // Grab the source URL from the public video details endpoint.
    const detail = await fetch(`${API}/api/videos/slug/${encodeURIComponent(v.slug)}`);
    if (!detail.ok) return new Response("Source lookup failed", { status: 502 });
    const dj = await detail.json();
    const sourceUrl = (dj.video || dj)?.sourceUrl || "";
    if (!/^https?:\/\/(?:[a-z0-9-]+\.)*rule34video\.com\//i.test(sourceUrl)) {
      return new Response("Not a rule34video source", { status: 404 });
    }

    const mp4 = await resolveMp4(sourceUrl);
    if (!mp4) return new Response("Could not resolve MP4", { status: 502 });

    // Stream it back with Range forwarded so ChatGPT or curl can seek.
    const range = request.headers.get("range");
    const upstream = await fetch(mp4, {
      headers: {
        "User-Agent": BROWSER_UA,
        "Referer": "https://rule34video.com/",
        ...(range ? { Range: range } : {}),
      },
      redirect: "follow",
    });
    if (!upstream.ok && upstream.status !== 206) return new Response("Upstream failed", { status: 502 });

    const headers = new Headers();
    headers.set("Content-Type", "video/mp4");
    headers.set("Content-Disposition", `inline; filename="${v.slug}.mp4"`);
    headers.set("Cache-Control", "public, max-age=1800");
    headers.set("Accept-Ranges", "bytes");
    for (const h of ["content-length", "content-range"]) {
      const val = upstream.headers.get(h);
      if (val) headers.set(h, val);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (e) {
    return new Response("Error: " + e.message, { status: 500 });
  }
}
