/**
 * Cloudflare Pages Function: /api/stream-r34
 *
 * Lightweight streaming proxy for Rule34Video CDN files. The browser
 * requests the video from our domain; this function streams it from
 * R34V's CDN. No buffering — bytes pipe straight through.
 *
 * Required because R34V's CDN tokens are IP-locked to the fetcher,
 * so a URL extracted server-side can't be loaded by the user's browser.
 *
 * Query: ?url=<rule34video CDN URL>
 * Supports Range requests for seeking.
 */

const ALLOWED_HOST_RE = /^(?:[a-z0-9-]+\.)*rule34video\.com$/i;
const ALLOWED_EXT_RE = /\.(mp4|m3u8|webm|ts)(?:$|\?)/i;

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

  // Validate: must be a rule34video.com host with a video file extension
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return Response.json({ error: 'Invalid URL' }, { status: 400, headers: corsHeaders });
  }

  if (!['https:', 'http:'].includes(parsed.protocol)) {
    return Response.json({ error: 'URL must be http(s)' }, { status: 400, headers: corsHeaders });
  }
  if (!ALLOWED_HOST_RE.test(parsed.hostname)) {
    return Response.json({ error: 'Only rule34video.com URLs are accepted' }, { status: 403, headers: corsHeaders });
  }
  if (!ALLOWED_EXT_RE.test(parsed.pathname) && !parsed.pathname.includes('/get_file/')) {
    return Response.json({ error: 'Only video files are accepted' }, { status: 403, headers: corsHeaders });
  }

  try {
    // Forward Range header for seeking support
    const upstreamHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': '*/*',
      'Referer': 'https://rule34video.com/',
    };

    const rangeHeader = request.headers.get('Range');
    if (rangeHeader) {
      upstreamHeaders['Range'] = rangeHeader;
    }

    const upstream = await fetch(parsed.href, {
      method: request.method,
      headers: upstreamHeaders,
      redirect: 'follow',
    });

    if (!upstream.ok && upstream.status !== 206) {
      return new Response(`Upstream error: ${upstream.status}`, {
        status: 502,
        headers: corsHeaders,
      });
    }

    // Build response headers — pass through content info for seeking
    const responseHeaders = { ...corsHeaders };

    const ct = upstream.headers.get('Content-Type');
    if (ct) responseHeaders['Content-Type'] = ct;

    const cl = upstream.headers.get('Content-Length');
    if (cl) responseHeaders['Content-Length'] = cl;

    const cr = upstream.headers.get('Content-Range');
    if (cr) responseHeaders['Content-Range'] = cr;

    const ar = upstream.headers.get('Accept-Ranges');
    if (ar) responseHeaders['Accept-Ranges'] = ar;
    else responseHeaders['Accept-Ranges'] = 'bytes';

    // Cache the stream briefly at the edge
    responseHeaders['Cache-Control'] = 'public, max-age=120';

    // Stream the body through — no buffering
    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (e) {
    return new Response(`Stream failed: ${e.message}`, {
      status: 502,
      headers: corsHeaders,
    });
  }
}
