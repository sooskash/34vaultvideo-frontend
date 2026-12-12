/**
 * 34vaultvideo: Rule34Video in-site player module
 *
 * Note: rule34video.com does not send Access-Control-Allow-Origin headers, so in
 * practice the browser blocks the CORS page fetch. When that happens, the module
 * builds the embed URL from the video ID, so playback does not depend on the fetch.
 */

const HOST_RE = /^(?:[a-z0-9-]+\.)*rule34video\.com$/i;
const EMBED_PATH_RE = /^\/embed\/(\d+)\/?$/i;
const PAGE_ID_RE = /^\/(?:video|videos)\/(\d+)(?:\/|$)/i;
const CDN_PATH_RE = /\/(?:get_file|remote_control\.php)\/|\.(?:mp4|m3u8|webm)(?:$|\?)/i;

const EXTRACTORS = [
  /<iframe\b[^>]*?\bsrc\s*=\s*["']([^"']*rule34video\.com\/embed\/\d+[^"']*)["']/i,
  /<meta\b[^>]*?\bproperty\s*=\s*["']og:video(?::(?:secure_)?url)?["'][^>]*?\bcontent\s*=\s*["']([^"']+)["']/i,
  /<meta\b[^>]*?\bcontent\s*=\s*["']([^"']+)["'][^>]*?\bproperty\s*=\s*["']og:video(?::(?:secure_)?url)?["']/i,
  /<link\b[^>]*?\bitemprop\s*=\s*["']embedUrl["'][^>]*?\bhref\s*=\s*["']([^"']+)["']/i,
  /"embedUrl"\s*:\s*"([^"]+)"/i,
  /<textarea\b[^>]*>[^<]*?(?:&lt;|<)iframe[^<]*?src=(?:&quot;|["'])([^"'&]*rule34video\.com\/embed\/\d+)/i,
  /\bvideo_url\s*:\s*['"](?!function\/)(https?:\/\/[^'"]+)['"]/i,
];

const SANDBOX = 'allow-same-origin allow-scripts allow-popups allow-forms';
const REFERRER_POLICY = 'no-referrer-when-downgrade';
const ALLOW = 'autoplay; fullscreen; picture-in-picture; encrypted-media';

function decodeEntities(s) {
  return s
    .replace(/\\\//g, '/')
    .replace(/&amp;/gi, '&')
    .replace(/&#0*38;/g, '&')
    .replace(/&#x0*26;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .trim();
}

export class Rule34VideoEmbed {
  constructor({ timeout = 8000, fetchPages = true, fetch: fetchImpl, cacheSize = 200 } = {}) {
    this.timeout = timeout;
    this.fetchPages = fetchPages;
    this.fetch = fetchImpl || globalThis.fetch?.bind(globalThis);
    this.cacheSize = cacheSize;
    this._cache = new Map();
    this._inflight = new Map();
  }

  static normalize(input, base) {
    if (input instanceof URL) input = input.href;
    if (typeof input !== 'string') return null;
    let raw = decodeEntities(input);
    if (raw.startsWith('//')) raw = 'https:' + raw;
    let url;
    try {
      url = new URL(raw, base || 'https://rule34video.com/');
    } catch {
      return null;
    }
    if (url.protocol === 'http:') url.protocol = 'https:';
    if (url.protocol !== 'https:') return null;
    if (!HOST_RE.test(url.hostname)) return null;
    if (url.username || url.password) return null;
    url.hash = '';
    return url;
  }

  static isEmbed(url) {
    return EMBED_PATH_RE.test(url.pathname);
  }

  static isCdn(url) {
    const host = url.hostname.toLowerCase();
    const isMainHost = host === 'rule34video.com' || host === 'www.rule34video.com';
    return CDN_PATH_RE.test(url.pathname + url.search) || (!isMainHost && !this.isEmbed(url));
  }

  static extractId(url) {
    const m = url.pathname.match(EMBED_PATH_RE) || url.pathname.match(PAGE_ID_RE);
    return m ? m[1] : null;
  }

  static embedFromId(id) {
    return id ? `https://rule34video.com/embed/${id}` : null;
  }

  static extractFromHtml(html, pageUrl) {
    if (typeof html !== 'string' || !html) return null;
    for (const re of EXTRACTORS) {
      const m = html.match(re);
      if (!m) continue;
      const candidate = Rule34VideoEmbed.normalize(m[1], pageUrl);
      if (candidate && (Rule34VideoEmbed.isEmbed(candidate) || Rule34VideoEmbed.isCdn(candidate))) {
        return candidate.href;
      }
    }
    const idMatch = html.match(/rule34video\.com\/embed\/(\d+)/i) || html.match(/\bvideo_id\s*[:=]\s*['"]?(\d+)/i);
    return idMatch ? Rule34VideoEmbed.embedFromId(idMatch[1]) : null;
  }

  async resolve(input) {
    const url = Rule34VideoEmbed.normalize(input);
    if (!url) throw new TypeError('Rule34VideoEmbed: not a valid rule34video.com URL');

    const key = url.href;
    if (this._cache.has(key)) return this._cache.get(key);
    if (this._inflight.has(key)) return this._inflight.get(key);

    const task = this._resolve(url).then(
      (res) => {
        this._remember(key, res);
        this._inflight.delete(key);
        return res;
      },
      (err) => {
        this._inflight.delete(key);
        throw err;
      }
    );
    this._inflight.set(key, task);
    return task;
  }

  async _resolve(url) {
    const id = Rule34VideoEmbed.extractId(url);

    if (Rule34VideoEmbed.isEmbed(url) || Rule34VideoEmbed.isCdn(url)) {
      return { src: url.href, method: 'direct', id };
    }

    if (this.fetchPages && this.fetch) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.timeout);
      try {
        const res = await this.fetch(url.href, {
          mode: 'cors',
          credentials: 'omit',
          redirect: 'follow',
          signal: ctrl.signal,
          headers: { Accept: 'text/html' },
        });
        if (res.ok) {
          const html = await res.text();
          const src = Rule34VideoEmbed.extractFromHtml(html, url.href);
          if (src) return { src, method: 'extracted', id: id ?? Rule34VideoEmbed.extractId(new URL(src)) };
        }
      } catch {
        /* CORS / network / abort -> fall through */
      } finally {
        clearTimeout(timer);
      }
    }

    const derived = Rule34VideoEmbed.embedFromId(id);
    if (derived) return { src: derived, method: 'derived', id };

    return { src: url.href, method: 'fallback', id: null };
  }

  _remember(key, value) {
    if (this._cache.size >= this.cacheSize) {
      this._cache.delete(this._cache.keys().next().value);
    }
    this._cache.set(key, value);
  }

  static buildIframe(src, { width = '100%', height = '100%', title = 'Video player', className = '', sandbox = SANDBOX, attrs = {} } = {}) {
    const safe = Rule34VideoEmbed.normalize(src);
    if (!safe) throw new TypeError('Rule34VideoEmbed: refusing to embed non-rule34video.com source');

    const iframe = document.createElement('iframe');
    iframe.setAttribute('src', safe.href);
    if (sandbox !== false) iframe.setAttribute('sandbox', String(sandbox || SANDBOX));
    iframe.setAttribute('loading', 'lazy');
    iframe.setAttribute('referrerpolicy', REFERRER_POLICY);
    iframe.setAttribute('allow', ALLOW);
    iframe.setAttribute('title', String(title));
    iframe.setAttribute('width', String(width));
    iframe.setAttribute('height', String(height));
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('scrolling', 'no');
    if (className) iframe.setAttribute('class', String(className));

    for (const [name, value] of Object.entries(attrs)) {
      const n = String(name).toLowerCase();
      if (n.startsWith('on') || n === 'src' || n === 'srcdoc' || n === 'sandbox') continue;
      iframe.setAttribute(n, String(value));
    }
    return iframe;
  }

  async createIframe(input, opts = {}) {
    const { src, method, id } = await this.resolve(input);
    const iframe = Rule34VideoEmbed.buildIframe(src, opts);
    iframe.dataset.r34Method = method;
    if (id) iframe.dataset.r34Id = id;
    return iframe;
  }

  async mount(container, input, opts = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!(el instanceof Element)) throw new TypeError('Rule34VideoEmbed: invalid container');
    const iframe = await this.createIframe(input, opts);
    el.replaceChildren(iframe);
    el.dispatchEvent(new CustomEvent('r34:mounted', { bubbles: true, detail: { iframe, src: iframe.src } }));
    return iframe;
  }

  clearCache() {
    this._cache.clear();
  }
}

export const rule34VideoEmbed = new Rule34VideoEmbed();

export async function embedRule34Video(container, url, opts) {
  return rule34VideoEmbed.mount(container, url, opts);
}

export default Rule34VideoEmbed;
