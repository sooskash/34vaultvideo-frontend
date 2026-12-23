// Test site only. The API accepts browser calls from 34vaultvideo.com and nowhere else,
// so *.pages.dev test deployments reach it through this same-origin pass-through.
// On the real domain it answers 404.
export async function onRequest({ request }) {
  const url = new URL(request.url);
  if (!url.hostname.endsWith(".pages.dev")) return new Response("Not found", { status: 404 });
  const path = url.pathname.replace(/^\/testapi/, "");
  if (!path.startsWith("/api/")) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  for (const h of ["authorization", "content-type", "accept", "range"]) {
    const v = request.headers.get(h); if (v) headers.set(h, v);
  }
  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") init.body = await request.arrayBuffer();
  const r = await fetch("https://api.34vault.com" + path + url.search, init);
  const out = new Headers(r.headers);
  out.delete("set-cookie");
  return new Response(r.body, { status: r.status, headers: out });
}
