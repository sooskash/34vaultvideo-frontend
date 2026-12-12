/**
 * Cloudflare Pages Function: /api/resolve-r34
 *
 * Fetches a Rule34Video page server-side, extracts the direct .mp4 CDN URL,
 * and returns it. The browser then plays it in a native <video> element.
 * The video itself is NOT proxied — it streams direct from R34V's CDN.
 *
 * If the page URL only yields an embed URL, the function fetches the embed
 * page too and extracts the video from there (two-hop resolution).
 *
 * Query: ?url=<rule34video.com URL>
 * Response: { src, type, id, method, tried } or { error }
 */

const HOST_RE = /^(?:[a-z0-9-]+\.)*rule34video\.com$/i;

// Priority-ordered: direct video files first, embeds last
// "Direct" extractors — these find .mp4/.m3u8/.webm URLs
const DIRECT_EXTRACTORS = [
  // KVS player: video_url: 'https://...'  or  video_url: "https://..."
  /\bvideo_url\s*[:=]\s*['"](?!function)(https?:\/\/[^'"]+)['"]/i,
  // KVS flashvars: video_url=https%3A...  (URL-encoded in flashvars)
  /\bvideo_url=([^&'">\s]+)/i,
  // <source src="...mp4...">
  /<source\b[^>]*?\bsrc\s*=\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8|webm)[^"']*)["']/i,
  // <video src="...">
  /<video\b[^>]*?\bsrc\s*=\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8|webm)[^"']*)["']/i,
  // JSON-LD contentUrl (direct file)
  /"contentUrl"\s*:\s*"(https?:\/\/[^"]+\.(?:mp4|m3u8|webm)[^"]*)"/i,
  // og:video pointing to a file (not an embed page)
  /<meta\b[^>]*?\bproperty\s*=\s*["']og:video(?::(?:secure_)?url)?["'][^>]*?\bcontent\s*=\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8|webm)[^"']*)["']/i,
  /<meta\b[^>]*?\bcontent\s*=\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8|webm)[^"']*)["'][^>]*?\bproperty\s*=\s*["']og:video/i,
  // KVS get_file pattern in any context
  /["'](https?:\/\/[^"']*rule34video\.com\/get_file\/[^"']+\.(?:mp4|m3u8|webm)[^"']*)["']/i,
  // Any URL ending in .mp4 in a script or attribute (broad catch)
  /["'](https?:\/\/[^"'\s]+\.mp4(?:\?[^"'\s]*)?)["']/i,
];

// "Embed" extractors — these find embed page URLs (we'll fetch those too)
const EMBED_EXTRACTORS = [
  // og:video pointing to an embed page
  /<meta\b[^>]*?\bproperty\s*=\s*["']og:video(?::(?:secure_)?url)?["'][^>]*?\bcontent\s*=\s*["'](https?:\/\/[^"']+)["']/i,
  /<meta\b[^>]*?\bcontent\s*=\s*["'](https?:\/\/[^"']+)["'][^>]*?\bproperty\s*=\s*["']og:video/i,
  // JSON-LD embedUrl
  /"embedUrl"\s*:\s*"(https?:\/\/[^"]+)"/i,
  // iframe src
  /<iframe\b[^>]*?\bsrc\s*=\s*["'](https?:\/\/[^"']*rule34video\.com\/embed\/\d+[^"']*)["']/i,
];

function extractId(url) {
  const m = url.match(/\/(?:embed|video|videos)\/(\d+)/);
  return m ? m[1] : null;
}

function classifySrc(src) {
  // R34V URLs can have .mp4/ with a trailing slash before query params
  if (/\.mp4(?:\/?\?|\/|$)/i.test(src)) return 'video';
  if (/\.webm(?:\/?\?|\/|$)/i.test(src)) return 'video';
  if (/\.m3u8(?:\/?\?|\/|$)/i.test(src)) return 'hls';
  if (/\/get_file\//i.test(src)) return 'video';
  if (/\/embed\/\d+/i.test(src)) return 'embed';
  return 'unknown';
}

function cleanSrc(raw) {
  let s = raw.replace(/\\\//g, '/').replace(/&amp;/g, '&');
  // Decode if URL-encoded
  if (s.includes('%3A') || s.includes('%2F')) {
    try { s = decodeURIComponent(s); } catch {}
  }
  return s.trim();
}

async function fetchPage(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.5',
    },
    redirect: 'follow',
    cf: { cacheTtl: 120, cacheEverything: true },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function findDirect(html) {
  for (const re of DIRECT_EXTRACTORS) {
    const m = html.match(re);
    if (m && m[1]) {
      const src = cleanSrc(m[1]);
      // Skip obvious non-video matches
      if (src.includes('.jpg') || src.includes('.png') || src.includes('.gif')) continue;
      if (src.includes('function/') || src.length < 20) continue;
      return src;
    }
  }
  return null;
}

function findEmbed(html) {
  for (const re of EMBED_EXTRACTORS) {
    const m = html.match(re);
    if (m && m[1]) {
      const src = cleanSrc(m[1]);
      if (/rule34video\.com/i.test(src)) return src;
    }
  }
  return null;
}

function makeStreamUrl(reqUrl, cdnSrc) {
  // Wrap the CDN URL through our streaming proxy so the browser can play it
  const streamBase = new URL('/api/stream-r34', reqUrl.origin);
  streamBase.searchParams.set('url', cdnSrc);
  return streamBase.href;
}

export async function onRequest(context) {
  const { request } = context;

  // Short cache — video CDN URLs often have expiring tokens
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'public, max-age=120',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const reqUrl = new URL(request.url);
  const targetUrl = reqUrl.searchParams.get('url');

  if (!targetUrl) {
    return Response.json({ error: 'Missing ?url= parameter' }, { status: 400, headers: corsHeaders });
  }

  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return Response.json({ error: 'Invalid URL' }, { status: 400, headers: corsHeaders });
  }

  if (!['https:', 'http:'].includes(parsed.protocol)) {
    return Response.json({ error: 'URL must be http(s)' }, { status: 400, headers: corsHeaders });
  }
  if (!HOST_RE.test(parsed.hostname)) {
    return Response.json({ error: 'Only rule34video.com URLs are accepted' }, { status: 400, headers: corsHeaders });
  }

  const id = extractId(parsed.pathname);
  const tried = [];

  try {
    // Step 1: Fetch the provided URL
    tried.push(parsed.href);
    const html = await fetchPage(parsed.href);

    // Step 2: Try to find a direct video file URL
    let directSrc = findDirect(html);
    if (directSrc) {
      const type = classifySrc(directSrc);
      return Response.json(
        { src: makeStreamUrl(reqUrl, directSrc), rawSrc: directSrc, type, id: id || extractId(directSrc), method: 'direct-from-page', tried },
        { headers: corsHeaders }
      );
    }

    // Step 3: Find an embed URL and fetch THAT page for the video
    const embedSrc = findEmbed(html);
    if (embedSrc) {
      tried.push(embedSrc);
      try {
        const embedHtml = await fetchPage(embedSrc);
        directSrc = findDirect(embedHtml);
        if (directSrc) {
          const type = classifySrc(directSrc);
          return Response.json(
            { src: makeStreamUrl(reqUrl, directSrc), rawSrc: directSrc, type, id: id || extractId(directSrc) || extractId(embedSrc), method: 'direct-from-embed', tried },
            { headers: corsHeaders }
          );
        }
      } catch {
        /* embed fetch failed — fall through */
      }
    }

    // Step 4: If this is a /video/ page, try the /embed/ URL directly
    if (id && !embedSrc?.includes(`/embed/${id}`)) {
      const embedUrl = `https://rule34video.com/embed/${id}`;
      tried.push(embedUrl);
      try {
        const embedHtml = await fetchPage(embedUrl);
        directSrc = findDirect(embedHtml);
        if (directSrc) {
          const type = classifySrc(directSrc);
          return Response.json(
            { src: makeStreamUrl(reqUrl, directSrc), rawSrc: directSrc, type, id, method: 'direct-from-constructed-embed', tried },
            { headers: corsHeaders }
          );
        }
      } catch {
        /* constructed embed fetch failed */
      }
    }

    // Nothing found — return what we have with debug info
    return Response.json(
      {
        error: 'Could not extract direct video URL',
        id,
        tried,
        // Include a snippet of what we found for debugging
        hint: embedSrc ? `Found embed URL but no video in it: ${embedSrc}` : 'No embed or video URL found in page',
      },
      { status: 404, headers: corsHeaders }
    );
  } catch (e) {
    return Response.json(
      { error: `Fetch failed: ${e.message}`, id, tried },
      { status: 502, headers: corsHeaders }
    );
  }
}
