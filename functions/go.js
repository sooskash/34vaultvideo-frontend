/**
 * Cloudflare Pages Function: /go
 *
 * Tracked redirect link for referral attribution.
 * Usage: /go?v=<video-slug>&ref=<source-tag>
 *
 * Logs the click (ref, slug, IP, timestamp, country) then redirects
 * to the watch page. The ref tag carries through to the watch page
 * so the view-dedup endpoint also records it.
 *
 * Source tags you define yourself — examples:
 *   tg-main     (main Telegram group)
 *   tg-vip      (VIP Telegram)
 *   ig-sfw1     (Instagram account 1)
 *   ig-sfw2     (Instagram account 2)
 *   tw-main     (Twitter/X)
 *   reddit      (Reddit posts)
 *   direct      (direct share)
 *
 * Analytics: GET /go?stats=1&key=<admin-key> returns click data
 */

// In-memory click log — persists as long as the Worker instance lives.
// For durable analytics, this should move to KV or D1 later.
// Structure: { ref, slug, country, ts }
const clickLog = [];
const MAX_LOG = 100000;

// Aggregated stats per ref source (survives longer than raw log)
const refStats = {};

function recordClick(ref, slug, country) {
  const now = Date.now();

  // Raw log (capped)
  if (clickLog.length >= MAX_LOG) clickLog.splice(0, clickLog.length - MAX_LOG + 1000);
  clickLog.push({ ref, slug, country, ts: now });

  // Aggregate stats
  if (!refStats[ref]) refStats[ref] = { clicks: 0, videos: {}, countries: {}, firstSeen: now, lastSeen: now };
  const s = refStats[ref];
  s.clicks++;
  s.lastSeen = now;
  s.videos[slug] = (s.videos[slug] || 0) + 1;
  if (country) s.countries[country] = (s.countries[country] || 0) + 1;

  // Also track daily
  const day = new Date(now).toISOString().slice(0, 10);
  if (!s.daily) s.daily = {};
  s.daily[day] = (s.daily[day] || 0) + 1;
  // Keep only last 90 days
  const days = Object.keys(s.daily).sort();
  if (days.length > 90) days.slice(0, days.length - 90).forEach(d => delete s.daily[d]);
}

export async function onRequest(context) {
  const { request, env } = context;
  const ADMIN_KEY = env.ADMIN_KEY || '';
  const url = new URL(request.url);

  // ── STATS ENDPOINT ──
  if (url.searchParams.get('stats') === '1') {
    const key = url.searchParams.get('key');
    if (key !== ADMIN_KEY) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const refFilter = url.searchParams.get('ref');
    const data = refFilter
      ? { [refFilter]: refStats[refFilter] || null }
      : refStats;

    // Build summary
    const summary = Object.entries(data)
      .filter(([, v]) => v)
      .map(([ref, s]) => ({
        ref,
        totalClicks: s.clicks,
        uniqueVideos: Object.keys(s.videos).length,
        topVideos: Object.entries(s.videos).sort((a, b) => b[1] - a[1]).slice(0, 5),
        topCountries: Object.entries(s.countries).sort((a, b) => b[1] - a[1]).slice(0, 10),
        daily: s.daily || {},
        firstSeen: new Date(s.firstSeen).toISOString(),
        lastSeen: new Date(s.lastSeen).toISOString(),
      }))
      .sort((a, b) => b.totalClicks - a.totalClicks);

    return Response.json({
      sources: summary,
      totalClicks: clickLog.length,
      logCap: MAX_LOG,
    }, {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  }

  // ── REDIRECT ──
  const slug = url.searchParams.get('v');
  const ref = (url.searchParams.get('ref') || 'direct').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30);

  if (!slug) {
    // No slug → redirect to homepage with ref
    recordClick(ref, '_homepage', request.headers.get('cf-ipcountry') || '');
    return Response.redirect('https://34vaultvideo.com/?ref=' + encodeURIComponent(ref), 302);
  }

  // Record the click
  const country = request.headers.get('cf-ipcountry') || '';
  recordClick(ref, slug, country);

  // Redirect to watch page with ref tag preserved
  const dest = `https://34vaultvideo.com/watch.html?slug=${encodeURIComponent(slug)}&ref=${encodeURIComponent(ref)}`;
  return Response.redirect(dest, 302);
}
