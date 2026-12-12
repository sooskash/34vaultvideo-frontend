/**
 * Cloudflare Pages Function: /api/view-dedup
 *
 * Server-side view deduplication layer. Sits between the frontend and
 * the backend's /api/videos/slug/:slug/view endpoint.
 *
 * Dedup logic:
 * - IP + slug hash → stored in a Map with timestamps
 * - Same IP can only count one view per video per hour
 * - Basic bot detection: rejects requests without proper headers
 *
 * Query: POST /api/view-dedup?slug=<video-slug>
 */

// In-memory dedup store (resets when the Worker restarts, which is fine —
// it's a best-effort anti-spam layer, not the only protection)
const seen = new Map();
const COOLDOWN = 3600 * 1000; // 1 hour
const MAX_ENTRIES = 50000;

function cleanOld() {
  if (seen.size < MAX_ENTRIES) return;
  const now = Date.now();
  for (const [key, ts] of seen) {
    if (now - ts > COOLDOWN) seen.delete(key);
  }
  // If still too big, drop oldest half
  if (seen.size > MAX_ENTRIES * 0.8) {
    const entries = [...seen.entries()].sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < entries.length / 2; i++) seen.delete(entries[i][0]);
  }
}

function getClientIP(request) {
  return request.headers.get('cf-connecting-ip')
    || request.headers.get('x-real-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'unknown';
}

function isLikelyBot(request) {
  const ua = (request.headers.get('user-agent') || '').toLowerCase();
  // No user-agent = bot
  if (!ua || ua.length < 10) return true;
  // Known bots
  if (/bot|crawl|spider|scrape|curl|wget|python|node-fetch|postman|httpie/i.test(ua)) return true;
  // Must have accept header (browsers always send one)
  if (!request.headers.get('accept')) return true;
  return false;
}

export async function onRequest(context) {
  const { request } = context;

  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  if (request.method !== 'POST') {
    return Response.json({ ok: false, error: 'POST only' }, { status: 405, headers });
  }

  const url = new URL(request.url);
  const slug = url.searchParams.get('slug');
  if (!slug) {
    return Response.json({ ok: false, error: 'Missing slug' }, { status: 400, headers });
  }

  // Bot check
  if (isLikelyBot(request)) {
    return Response.json({ ok: true, deduped: true, reason: 'bot' }, { headers });
  }

  // IP dedup
  const ip = getClientIP(request);
  const key = `${ip}:${slug}`;

  cleanOld();

  const lastSeen = seen.get(key) || 0;
  if (Date.now() - lastSeen < COOLDOWN) {
    return Response.json({ ok: true, deduped: true }, { headers });
  }

  seen.set(key, Date.now());

  // Forward to the real backend
  try {
    const API = 'https://api.34vault.com';
    const r = await fetch(`${API}/api/videos/slug/${encodeURIComponent(slug)}/view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const d = await r.json().catch(() => ({}));
    return Response.json({ ok: true, counted: true, ...d }, { headers });
  } catch (e) {
    return Response.json({ ok: false, error: e.message }, { status: 502, headers });
  }
}
