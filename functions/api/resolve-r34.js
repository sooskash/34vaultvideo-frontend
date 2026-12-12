/**
 * Cloudflare Pages Function: /api/resolve-r34
 *
 * Accepts a Rule34Video page or embed URL, fetches it server-side (no CORS),
 * extracts the direct video source (.mp4 / .m3u8) or embed URL, and returns
 * it as JSON. The video itself is NOT proxied — the browser fetches it
 * directly from R34V's CDN.
 *
 * Query: ?url=<rule34video.com page or embed URL>
 * Response: { src, type, id } or { error }
 */

const HOST_RE = /^(?:[a-z0-9-]+\.)*rule34video\.com$/i;

// Patterns to pull the actual video file or embed from the HTML
const EXTRACTORS = [
  // KVS player video_url (direct .mp4/.m3u8)
  /\bvideo_url\s*:\s*['"](?!function\/)(https?:\/\/[^'"]+)['"]/i,
  // <source src="...">
  /<source\b[^>]*?\bsrc\s*=\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8|webm)[^"']*)["']/i,
  // og:video meta
  /<meta\b[^>]*?\bproperty\s*=\s*["']og:video(?::(?:secure_)?url)?["'][^>]*?\bcontent\s*=\s*["'](https?:\/\/[^"']+)["']/i,
  /<meta\b[^>]*?\bcontent\s*=\s*["'](https?:\/\/[^"']+)["'][^>]*?\bproperty\s*=\s*["']og:video(?::(?:secure_)?url)?["']/i,
  // JSON-LD embedUrl
  /"embedUrl"\s*:\s*"(https?:\/\/[^"]+)"/i,
  // JSON-LD contentUrl (direct file)
  /"contentUrl"\s*:\s*"(https?:\/\/[^"]+)"/i,
  // iframe embed src
  /<iframe\b[^>]*?\bsrc\s*=\s*["'](https?:\/\/[^"']*rule34video\.com\/embed\/\d+[^"']*)["']/i,
  // textarea embed code
  /<textarea\b[^>]*>[^<]*?(?:&lt;|<)iframe[^<]*?src=(?:&quot;|["'])(https?:\/\/[^"'&]*rule34video\.com\/embed\/\d+)/i,
];

function extractId(url) {
  const m = url.match(/\/(?:embed|video|videos)\/(\d+)/);
  return m ? m[1] : null;
}

function classifySrc(src) {
  if (/\.(?:mp4|webm)(?:$|\?)/.test(src)) return 'video';
  if (/\.m3u8(?:$|\?)/.test(src)) return 'hls';
  if (/\/embed\/\d+/.test(src)) return 'embed';
  return 'unknown';
}

export async function onRequest(context) {
  const { request } = context;

  // CORS headers for the frontend
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'public, max-age=600',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const reqUrl = new URL(request.url);
  const targetUrl = reqUrl.searchParams.get('url');

  if (!targetUrl) {
    return Response.json({ error: 'Missing ?url= parameter' }, { status: 400, headers: corsHeaders });
  }

  // Validate the URL is actually rule34video.com
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return Response.json({ error: 'Invalid URL' }, { status: 400, headers: corsHeaders });
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return Response.json({ error: 'URL must be http(s)' }, { status: 400, headers: corsHeaders });
  }
  if (!HOST_RE.test(parsed.hostname)) {
    return Response.json({ error: 'Only rule34video.com URLs are accepted' }, { status: 400, headers: corsHeaders });
  }

  const id = extractId(parsed.pathname);

  try {
    // Fetch the page server-side — no CORS restrictions
    const res = await fetch(parsed.href, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; 34VaultVideo/1.0)',
        'Accept': 'text/html,application/xhtml+xml',
      },
      redirect: 'follow',
      cf: { cacheTtl: 600, cacheEverything: true },
    });

    if (!res.ok) {
      return Response.json(
        { error: `Upstream returned ${res.status}`, id },
        { status: 502, headers: corsHeaders }
      );
    }

    const html = await res.text();

    // Try each extractor in priority order (direct video first, then embed)
    for (const re of EXTRACTORS) {
      const m = html.match(re);
      if (m && m[1]) {
        const src = m[1].replace(/\\\//g, '/').replace(/&amp;/g, '&');
        const type = classifySrc(src);
        return Response.json(
          { src, type, id: id || extractId(src), method: 'extracted' },
          { headers: corsHeaders }
        );
      }
    }

    // Fallback: construct embed URL from ID
    if (id) {
      return Response.json(
        { src: `https://rule34video.com/embed/${id}`, type: 'embed', id, method: 'derived' },
        { headers: corsHeaders }
      );
    }

    return Response.json(
      { error: 'Could not extract video source from page', id },
      { status: 404, headers: corsHeaders }
    );
  } catch (e) {
    return Response.json(
      { error: `Fetch failed: ${e.message}`, id },
      { status: 502, headers: corsHeaders }
    );
  }
}
