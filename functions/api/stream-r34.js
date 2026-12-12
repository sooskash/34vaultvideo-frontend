/**
 * Cloudflare Pages Function: /api/stream-r34
 *
 * All-in-one: accepts a Rule34Video page/embed/CDN URL, resolves the
 * direct .mp4 server-side, and immediately streams the video bytes.
 * No gap between extraction and fetch = no expired tokens.
 *
 * Query: ?url=<any rule34video.com URL>
 * Supports Range requests for seeking.
 *
 * Also accepts ?raw=<CDN URL> to stream a known CDN URL directly
 * (used internally when the resolver already has the URL).
 */

const HOST_RE = /^(?:[a-z0-9-]+\.)*rule34video\.com$/i;

// Extractors for direct video URLs from HTML
const DIRECT_EXTRACTORS = [
  /\bvideo_url\s*[:=]\s*['"](?!function)(https?:\/\/[^'"]+)['"]/i,
  /\bvideo_url=([^&'">\s]+)/i,
  /<source\b[^>]*?\bsrc\s*=\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8|webm)[^"']*)["']/i,
  /<video\b[^>]*?\bsrc\s*=\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8|webm)[^"']*)["']/i,
  /"contentUrl"\s*:\s*"(https?:\/\/[^"]+\.(?:mp4|m3u8|webm)[^"]*)"/i,
  /<meta\b[^>]*?\bproperty\s*=\s*["']og:video(?::(?:secure_)?url)?["'][^>]*?\bcontent\s*=\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8|webm)[^"']*)["']/i,
  /<meta\b[^>]*?\bcontent\s*=\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8|webm)[^"']*)["'][^>]*?\bproperty\s*=\s*["']og:video/i,
  /["'](https?:\/\/[^"'\s]*rule34video\.com\/get_file\/[^"'\s]+)["']/i,
  /["'](https?:\/\/[^"'\s]+\.mp4(?:\/?\?[^"'\s]*)?)["']/i,
];

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function validateR34Url(urlStr) {
  let parsed;
  try { parsed = new URL(urlStr); } catch { return null; }
  if (!['https:', 'http:'].includes(parsed.protocol)) return null;
  if (!HOST_RE.test(parsed.hostname)) return null;
  return parsed;
}

function extractId(url) {
  const m = url.match(/\/(?:embed|video|videos)\/(\d+)/);
  return m ? m[1] : null;
}

function cleanSrc(raw) {
  let s = raw.replace(/\\\//g, '/').replace(/&amp;/g, '&');
  if (s.includes('%3A') || s.includes('%2F')) {
    try { s = decodeURIComponent(s); } catch {}
  }
  return s.trim();
}

function isVideoUrl(src) {
  return /\.(?:mp4|webm|m3u8)(?:\/?\?|\/|$)/i.test(src) || /\/get_file\//i.test(src);
}

async function fetchHtml(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': BROWSER_UA,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.5',
      'Referer': 'https://rule34video.com/',
    },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function findDirectUrl(html) {
  for (const re of DIRECT_EXTRACTORS) {
    const m = html.match(re);
    if (m && m[1]) {
      const src = cleanSrc(m[1]);
      if (src.includes('.jpg') || src.includes('.png') || src.includes('.gif')) continue;
      if (src.includes('function/') || src.length < 20) continue;
      return src;
    }
  }
  return null;
}

async function resolveVideoUrl(targetUrl) {
  const parsed = validateR34Url(targetUrl);
  if (!parsed) throw new Error('Invalid rule34video.com URL');

  // If it's already a CDN/video file URL, use directly
  if (isVideoUrl(parsed.href)) {
    return parsed.href;
  }

  const id = extractId(parsed.pathname);

  // Step 1: Fetch the page and look for a direct video URL
  const html = await fetchHtml(parsed.href);
  let videoUrl = findDirectUrl(html);
  if (videoUrl) return videoUrl;

  // Step 2: Look for embed URL in page, fetch that
  const embedMatch = html.match(/<meta\b[^>]*?content\s*=\s*["'](https?:\/\/[^"']*rule34video\.com\/embed\/\d+[^"']*)["']/i)
    || html.match(/"embedUrl"\s*:\s*"(https?:\/\/[^"]*rule34video\.com\/embed\/\d+[^"]*)"/i)
    || html.match(/<iframe\b[^>]*?src\s*=\s*["'](https?:\/\/[^"']*rule34video\.com\/embed\/\d+[^"']*)["']/i);

  if (embedMatch) {
    try {
      const embedHtml = await fetchHtml(cleanSrc(embedMatch[1]));
      videoUrl = findDirectUrl(embedHtml);
      if (videoUrl) return videoUrl;
    } catch { /* fall through */ }
  }

  // Step 3: Construct embed URL from ID and try that
  if (id) {
    const constructedEmbed = `https://rule34video.com/embed/${id}`;
    if (!embedMatch || !cleanSrc(embedMatch[1]).includes(`/embed/${id}`)) {
      try {
        const embedHtml = await fetchHtml(constructedEmbed);
        videoUrl = findDirectUrl(embedHtml);
        if (videoUrl) return videoUrl;
      } catch { /* fall through */ }
    }
  }

  throw new Error('Could not extract video URL from page');
}

async function streamVideo(videoUrl, request, corsHeaders) {
  const upstreamHeaders = {
    'User-Agent': BROWSER_UA,
    'Accept': '*/*',
    'Referer': 'https://rule34video.com/',
  };

  const rangeHeader = request.headers.get('Range');
  if (rangeHeader) {
    upstreamHeaders['Range'] = rangeHeader;
  }

  const upstream = await fetch(videoUrl, {
    method: request.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: upstreamHeaders,
    redirect: 'follow',
  });

  if (!upstream.ok && upstream.status !== 206) {
    // Check if we got HTML back instead of video (error page)
    const ct = upstream.headers.get('Content-Type') || '';
    if (ct.includes('text/html')) {
      throw new Error(`CDN returned HTML error page (${upstream.status})`);
    }
    throw new Error(`CDN returned ${upstream.status}`);
  }

  // Verify we're getting video, not an error page
  const ct = upstream.headers.get('Content-Type') || '';
  if (ct.includes('text/html')) {
    throw new Error('CDN returned HTML instead of video — token may be invalid');
  }

  const responseHeaders = { ...corsHeaders };
  if (ct) responseHeaders['Content-Type'] = ct;
  else responseHeaders['Content-Type'] = 'video/mp4';

  const cl = upstream.headers.get('Content-Length');
  if (cl) responseHeaders['Content-Length'] = cl;

  const cr = upstream.headers.get('Content-Range');
  if (cr) responseHeaders['Content-Range'] = cr;

  responseHeaders['Accept-Ranges'] = upstream.headers.get('Accept-Ranges') || 'bytes';
  responseHeaders['Cache-Control'] = 'public, max-age=60';

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export async function onRequest(context) {
  const { request } = context;

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: corsHeaders });
  }

  const reqUrl = new URL(request.url);
  const targetUrl = reqUrl.searchParams.get('url');

  if (!targetUrl) {
    return Response.json({ error: 'Missing ?url= parameter' }, { status: 400, headers: corsHeaders });
  }

  if (!validateR34Url(targetUrl)) {
    return Response.json({ error: 'Only rule34video.com URLs are accepted' }, { status: 403, headers: corsHeaders });
  }

  try {
    // Resolve page URL → direct .mp4 URL (all server-side, no token gap)
    const videoUrl = await resolveVideoUrl(targetUrl);

    // Stream the video bytes through
    return await streamVideo(videoUrl, request, corsHeaders);
  } catch (e) {
    return Response.json(
      { error: e.message },
      { status: 502, headers: corsHeaders }
    );
  }
}
