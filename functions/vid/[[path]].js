// Video in every quality the source has.
//   /vid/<slug>.json        -> {"q":[360,480,720,1080],"tl":{"url","every","count"}}
//   /vid/<slug>/<h>.mp4     -> the best file that is <h> or smaller (range requests supported)
// The resolved addresses are remembered for 10 minutes, so seeking does not
// re-read the source page each time (which is what made seeks slow before).
const API = "https://api.34vault.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36";
const REF = { "User-Agent": UA, Referer: "https://rule34video.com/" };
const TTL = 600;

function height(label, url) {
  const s = `${label || ""} ${url}`;
  if (/\b4k\b|2160/i.test(s)) return 2160;
  const m = /(\d{3,4})p\b/i.exec(label || "") || /_(\d{3,4})p?\.mp4/i.exec(url);
  return m ? +m[1] : 0;
}
async function resolve(slug, origin, ctx, fresh) {
  const key = new Request(`${origin}/vid-cache/${encodeURIComponent(slug)}`), cache = caches.default;
  if (!fresh) { const c = await cache.match(key); if (c) return c.json(); }
  const d = await fetch(`${API}/api/videos/slug/${encodeURIComponent(slug)}`);
  if (!d.ok) return null;
  const j = await d.json(), src = (j.video || j).sourceUrl || "";
  if (!/^https:\/\/(?:[a-z0-9-]+\.)*rule34video\.com\/video\/\d+\//i.test(src)) return null;
  const r = await fetch(src, { headers: REF });
  if (!r.ok) return null;
  const html = await r.text(), v = {};
  for (const m of html.matchAll(/\b(video_url|video_alt_url\d?|video_url_text|video_alt_url\d?_text|timeline_screens_\w+)\s*:\s*'([^']*)'/g)) if (!(m[1] in v)) v[m[1]] = m[2];
  const files = {};
  for (const k of ["video_url", "video_alt_url", "video_alt_url2", "video_alt_url3", "video_alt_url4", "video_alt_url5"]) {
    const u = (v[k] || "").replace(/^function\/0\//, "").replace(/&amp;/g, "&");
    if (!/^https:\/\/(?:[a-z0-9-]+\.)*rule34video\.com\/get_file\//i.test(u)) continue;
    const h = height(v[k + "_text"], u); if (h && !files[h]) files[h] = u;
  }
  if (!Object.keys(files).length) return null;
  const out = { files, tl: v.timeline_screens_url ? { url: v.timeline_screens_url, every: +v.timeline_screens_interval || 10, count: +v.timeline_screens_count || 0 } : null };
  ctx.waitUntil(cache.put(key, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${TTL}` } })));
  return out;
}
function pick(files, want) { const hs = Object.keys(files).map(Number).sort((a, b) => b - a); return files[hs.find(h => h <= want) || hs[hs.length - 1]]; }

export async function onRequest(ctx) {
  const { request } = ctx, url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Not allowed", { status: 405 });
  let m = /^\/vid\/([a-z0-9][a-z0-9_-]{0,300})\.json$/i.exec(url.pathname);
  if (m) {
    const r = await resolve(m[1], url.origin, ctx).catch(() => null);
    if (!r) return Response.json({ q: [] }, { status: 404, headers: { "Cache-Control": "no-store" } });
    return Response.json({ q: Object.keys(r.files).map(Number).sort((a, b) => a - b), tl: r.tl }, { headers: { "Cache-Control": "public, max-age=300" } });
  }
  m = /^\/vid\/([a-z0-9][a-z0-9_-]{0,300})\/(\d{3,4})\.mp4$/i.exec(url.pathname);
  if (!m) return new Response("Not found", { status: 404 });
  const range = request.headers.get("range");
  for (const fresh of [false, true]) {          // a remembered address can expire: look it up once more
    const r = await resolve(m[1], url.origin, ctx, fresh).catch(() => null);
    if (!r) continue;
    const up = await fetch(pick(r.files, +m[2]), { method: request.method, headers: range ? { ...REF, Range: range } : REF, redirect: "follow" });
    if (!/^video\/|octet-stream/.test(up.headers.get("content-type") || "") || (up.status !== 200 && up.status !== 206 && up.status !== 416)) continue;
    const h = new Headers({ "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=1800" });
    for (const k of ["content-length", "content-range"]) { const x = up.headers.get(k); if (x) h.set(k, x); }
    if (url.searchParams.get("dl") === "1") h.set("Content-Disposition", `attachment; filename="${m[1].slice(0, 80)}-${m[2]}p.mp4"`);
    return new Response(up.body, { status: up.status, headers: h });
  }
  return new Response("Source unavailable", { status: 502 });
}
