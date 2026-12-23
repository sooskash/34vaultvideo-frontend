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
  if (r.status === 404 || r.status === 410) return { gone: true };
  if (!r.ok) return null;
  const html = await r.text(), v = {};
  for (const m of html.matchAll(/\b(video_url|video_alt_url\d?|video_url_text|video_alt_url\d?_text|timeline_screens_\w+)\s*:\s*'([^']*)'/g)) if (!(m[1] in v)) v[m[1]] = m[2];
  const files = {};
  for (const k of ["video_url", "video_alt_url", "video_alt_url2", "video_alt_url3", "video_alt_url4", "video_alt_url5"]) {
    const u = (v[k] || "").replace(/^function\/0\//, "").replace(/&amp;/g, "&");
    if (!/^https:\/\/(?:[a-z0-9-]+\.)*rule34video\.com\/get_file\//i.test(u)) continue;
    const h = height(v[k + "_text"], u); if (h && !files[h]) files[h] = u;
  }
  if (!Object.keys(files).length) return /class="no-player"|not allowed to watch this video|either deleted by/i.test(html) ? { gone: true } : null;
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
    if (r && r.gone) return Response.json({ q: [], gone: true }, { status: 410, headers: { "Cache-Control": "public, max-age=300" } });
    if (!r) return Response.json({ q: [] }, { status: 404, headers: { "Cache-Control": "no-store" } });
    return Response.json({ q: Object.keys(r.files).map(Number).sort((a, b) => a - b), tl: r.tl }, { headers: { "Cache-Control": "public, max-age=300" } });
  }
  m = /^\/vid\/([a-z0-9][a-z0-9_-]{0,300})\/(\d{3,4})\.mp4$/i.exec(url.pathname);
  if (!m) return new Response("Not found", { status: 404 });
  const range = request.headers.get("range"), cache = caches.default, t0 = Date.now(), notes = [];
  const hd = range ? { ...REF, Range: range } : REF;
  const good = r => /^video\/|octet-stream/.test(r.headers.get("content-type") || "") && (r.status === 200 || r.status === 206 || r.status === 416);
  const send = up => {
    const h = new Headers({ "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=1800", "Server-Timing": `src;desc="${notes.join(" ")}";dur=${Date.now() - t0}` });
    for (const k of ["content-length", "content-range"]) { const x = up.headers.get(k); if (x) h.set(k, x); }
    if (url.searchParams.get("dl") === "1") h.set("Content-Disposition", `attachment; filename="${m[1].slice(0, 80)}-${m[2]}p.mp4"`);
    return new Response(up.body, { status: up.status, headers: h });
  };
  // 1. The file's final address from a moment ago: no look-up, no redirect. This is what makes skipping quick.
  const fkey = new Request(`${url.origin}/vid-cache/file/${encodeURIComponent(m[1])}/${m[2]}`);
  const known = await cache.match(fkey);
  if (known) {
    const up = await fetch(await known.text(), { method: request.method, headers: hd, redirect: "manual" }).catch(() => null);
    if (up && good(up)) { notes.push("direct"); return send(up); }
    notes.push("stale" + (up ? up.status : "")); ctx.waitUntil(cache.delete(fkey));
  }
  // 2. Otherwise look it up, and again from scratch if that fails.
  for (const fresh of [false, true, true]) {
    if (notes.length > 1) await new Promise(r => setTimeout(r, 250));
    const r = await resolve(m[1], url.origin, ctx, fresh).catch(() => null);
    if (r && r.gone) return new Response("Gone", { status: 410 });
    if (!r) { notes.push("nopage"); continue; }
    const up = await fetch(pick(r.files, +m[2]), { method: request.method, headers: hd, redirect: "follow" }).catch(() => null);
    if (!up || !good(up)) { notes.push("f" + (up ? up.status : "x")); continue; }
    notes.push(fresh ? "fresh" : "lookup");
    if (up.url && /^https:/.test(up.url)) ctx.waitUntil(cache.put(fkey, new Response(up.url, { headers: { "Cache-Control": "public, max-age=480" } })));
    return send(up);
  }
  return new Response("Source unavailable: " + notes.join(" "), { status: 502, headers: { "Cache-Control": "no-store" } });
}
