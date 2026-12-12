/**
 * Cloudflare Pages Function: /api/resolve-r34-meta
 *
 * Fetches a Rule34Video video page and extracts metadata:
 * title, artist, tags, categories, thumbnail, duration, embed URL.
 * Used by the bulk importer to auto-fill import fields.
 *
 * Query: ?url=<rule34video.com video URL>
 * Response: { id, title, artist, tags, categories, thumbUrl, duration, embedUrl, sourceUrl }
 */

const HOST_RE = /^(?:[a-z0-9-]+\.)*rule34video\.com$/i;
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function extractId(url) {
  const m = url.match(/\/(?:embed|video|videos)\/(\d+)/);
  return m ? m[1] : null;
}

function decodeHtml(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
    .trim();
}

function extractMeta(html, pageUrl) {
  const result = {
    title: '',
    artist: '',
    artists: [],
    tags: [],
    categories: [],
    thumbUrl: '',
    duration: 0,
    embedUrl: '',
    videoUrl: '',
  };

  // Title: <title>...- Rule34Video</title> or og:title
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (titleMatch) {
    result.title = decodeHtml(titleMatch[1])
      .replace(/\s*[-|]\s*Rule34Video.*$/i, '')
      .replace(/\s*[-|]\s*rule34video\.com.*$/i, '')
      .trim();
  }
  const ogTitle = html.match(/<meta\b[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)
    || html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:title["']/i);
  if (ogTitle && (!result.title || ogTitle[1].length > result.title.length)) {
    result.title = decodeHtml(ogTitle[1]).replace(/\s*[-|]\s*Rule34Video.*$/i, '').trim();
  }

  // Thumbnail: og:image
  const ogImg = html.match(/<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)
    || html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
  if (ogImg) result.thumbUrl = decodeHtml(ogImg[1]);

  // Duration from og:video:duration or the page text
  const durMeta = html.match(/<meta\b[^>]*property=["'](?:og:)?video:duration["'][^>]*content=["'](\d+)["']/i);
  if (durMeta) result.duration = parseInt(durMeta[1], 10);

  // Duration from "Duration: X:XX" text
  if (!result.duration) {
    const durText = html.match(/Duration[:\s]*(\d+):(\d{2})(?::(\d{2}))?/i);
    if (durText) {
      if (durText[3]) result.duration = parseInt(durText[1])*3600 + parseInt(durText[2])*60 + parseInt(durText[3]);
      else result.duration = parseInt(durText[1])*60 + parseInt(durText[2]);
    }
  }

  // JSON-LD data
  const jsonLdMatch = html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
  if (jsonLdMatch) {
    try {
      const ld = JSON.parse(jsonLdMatch[1]);
      if (ld.name && !result.title) result.title = ld.name;
      if (ld.thumbnailUrl) result.thumbUrl = result.thumbUrl || ld.thumbnailUrl;
      if (ld.duration) {
        // ISO 8601 duration: PT1M30S
        const dm = String(ld.duration).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
        if (dm && !result.duration) {
          result.duration = (parseInt(dm[1]||0)*3600) + (parseInt(dm[2]||0)*60) + parseInt(dm[3]||0);
        }
      }
      if (ld.embedUrl) result.embedUrl = ld.embedUrl;
      if (ld.author) {
        const name = typeof ld.author === 'string' ? ld.author : ld.author.name;
        if (name) { result.artist = name; result.artists.push(name); }
      }
    } catch {}
  }

  // Embed URL fallback
  if (!result.embedUrl) {
    const id = extractId(pageUrl);
    if (id) result.embedUrl = `https://rule34video.com/embed/${id}`;
  }

  // Artists/models from KVS "Models:" section
  // R34V uses <a href="/models/...">Name</a> links
  const modelSection = html.match(/(?:Models?|Artists?|Uploaded\s+by)[:\s]*<[^>]*>([\s\S]*?)(?:<\/div>|<\/p>|<br|<h)/i);
  if (modelSection) {
    const links = [...modelSection[1].matchAll(/<a\b[^>]*>([^<]+)<\/a>/gi)];
    const names = links.map(m => decodeHtml(m[1]).trim()).filter(n => n && n.length < 60);
    if (names.length) {
      result.artists = names;
      result.artist = names[0];
    }
  }

  // Tags from KVS tag links
  // R34V uses: <a class="..." href="/search/?q=tag">tag</a> or similar
  const tagSection = html.match(/(?:Tags?|Categories)[:\s]*<[^>]*>([\s\S]*?)(?:<\/div>|<\/p>|<\/ul>)/i);
  if (tagSection) {
    const tagLinks = [...tagSection[1].matchAll(/<a\b[^>]*>([^<]+)<\/a>/gi)];
    result.tags = tagLinks
      .map(m => decodeHtml(m[1]).trim().toLowerCase())
      .filter(t => t && t.length < 50 && t.length > 1)
      .slice(0, 20);
  }

  // Also try broader tag extraction from tag cloud / sidebar
  if (!result.tags.length) {
    const allTags = [...html.matchAll(/href="[^"]*(?:tag|search|category)[^"]*"[^>]*>([^<]{2,40})<\/a>/gi)];
    result.tags = [...new Set(allTags.map(m => decodeHtml(m[1]).trim().toLowerCase()))]
      .filter(t => t.length > 1 && !t.includes('rule34') && !t.includes('video'))
      .slice(0, 20);
  }

  // Categories: R34V often has a "Categories:" section separate from tags
  const catSection = html.match(/Categor(?:y|ies)[:\s]*<[^>]*>([\s\S]*?)(?:<\/div>|<\/p>)/i);
  if (catSection) {
    const catLinks = [...catSection[1].matchAll(/<a\b[^>]*>([^<]+)<\/a>/gi)];
    result.categories = catLinks
      .map(m => decodeHtml(m[1]).trim())
      .filter(c => c && c.length < 50 && c.length > 1)
      .slice(0, 5);
  }

  // Video file URL (for the streaming proxy)
  const videoUrlMatch = html.match(/\bvideo_url\s*[:=]\s*['"](?!function)(https?:\/\/[^'"]+)['"]/i);
  if (videoUrlMatch) result.videoUrl = videoUrlMatch[1].replace(/\\\//g, '/');

  return result;
}

export async function onRequest(context) {
  const { request } = context;

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'public, max-age=300',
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
  try { parsed = new URL(targetUrl); } catch {
    return Response.json({ error: 'Invalid URL' }, { status: 400, headers: corsHeaders });
  }

  if (!HOST_RE.test(parsed.hostname)) {
    return Response.json({ error: 'Only rule34video.com URLs' }, { status: 400, headers: corsHeaders });
  }

  const id = extractId(parsed.pathname);
  if (!id) {
    return Response.json({ error: 'Could not extract video ID from URL' }, { status: 400, headers: corsHeaders });
  }

  try {
    // Fetch the video page
    const pageUrl = `https://rule34video.com/video/${id}/`;
    const res = await fetch(pageUrl, {
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.5',
        'Referer': 'https://rule34video.com/',
      },
      redirect: 'follow',
      cf: { cacheTtl: 300, cacheEverything: true },
    });

    if (!res.ok) {
      return Response.json({ error: `Page returned ${res.status}` }, { status: 502, headers: corsHeaders });
    }

    const html = await res.text();

    // Check for DDoS-Guard / access denied
    if (html.length < 200 || html.includes('Access denied')) {
      // Try the embed page instead — DDoS-Guard often doesn't protect it
      const embedUrl = `https://rule34video.com/embed/${id}/`;
      const embedRes = await fetch(embedUrl, {
        headers: { 'User-Agent': BROWSER_UA, 'Accept': 'text/html' },
        redirect: 'follow',
        cf: { cacheTtl: 300, cacheEverything: true },
      });

      if (!embedRes.ok) {
        return Response.json({ error: 'DDoS protection blocked access' }, { status: 502, headers: corsHeaders });
      }

      const embedHtml = await embedRes.text();
      const meta = extractMeta(embedHtml, embedUrl);
      meta.embedUrl = embedUrl;

      return Response.json({
        id,
        sourceUrl: pageUrl,
        ...meta,
        partial: true,
        note: 'Extracted from embed page (main page blocked by DDoS-Guard). Title and tags may be incomplete.',
      }, { headers: corsHeaders });
    }

    const meta = extractMeta(html, pageUrl);

    return Response.json({
      id,
      sourceUrl: pageUrl,
      ...meta,
    }, { headers: corsHeaders });

  } catch (e) {
    return Response.json({ error: `Fetch failed: ${e.message}` }, { status: 502, headers: corsHeaders });
  }
}
