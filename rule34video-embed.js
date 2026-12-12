/**
 * 34vaultvideo: Rule34Video in-site player module
 *
 * Uses a server-side resolver (/api/resolve-r34) to extract the direct video
 * source from rule34video.com pages. Plays direct .mp4/.webm files in a native
 * <video> element (no iframe framing issues). Falls back to iframe embed only
 * when the resolver returns an embed URL or is unavailable.
 */

const HOST_RE = /^(?:[a-z0-9-]+\.)*rule34video\.com$/i;
const EMBED_PATH_RE = /^\/embed\/(\d+)\/?$/i;
const PAGE_ID_RE = /^\/(?:video|videos)\/(\d+)(?:\/|$)/i;
const CDN_PATH_RE = /\/(?:get_file|remote_control\.php)\/|\.(?:mp4|m3u8|webm)(?:\/?\?|\/|$)/i;

const SANDBOX = 'allow-same-origin allow-scripts allow-popups allow-forms';
const REFERRER_POLICY = 'no-referrer';
const ALLOW = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
const RESOLVER_PATH = '/api/resolve-r34';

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
  constructor({ timeout = 10000, resolverBase = '', cacheSize = 200 } = {}) {
    this.timeout = timeout;
    this.resolverBase = resolverBase; // e.g. '' for same-origin, or 'https://34vaultvideo.com'
    this.cacheSize = cacheSize;
    this._cache = new Map();
    this._inflight = new Map();
  }

  /* ── URL helpers ─────────────────────────────────────────────── */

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

  static extractId(input) {
    const url = typeof input === 'string' ? Rule34VideoEmbed.normalize(input) : input;
    if (!url) return null;
    const m = url.pathname.match(EMBED_PATH_RE) || url.pathname.match(PAGE_ID_RE);
    return m ? m[1] : null;
  }

  static embedFromId(id) {
    return id ? `https://rule34video.com/embed/${id}` : null;
  }

  /* ── Resolve: get the playable source ────────────────────────── */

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

    // CDN links are already direct video files — use as-is
    if (Rule34VideoEmbed.isCdn(url)) {
      return { src: url.href, type: 'video', method: 'direct', id };
    }

    // Try the server-side resolver first (bypasses CORS + frame-busting)
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.timeout);
      try {
        const resolverUrl = `${this.resolverBase}${RESOLVER_PATH}?url=${encodeURIComponent(url.href)}`;
        const res = await fetch(resolverUrl, {
          signal: ctrl.signal,
          headers: { Accept: 'application/json' },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.src) {
            return {
              src: data.src,
              type: data.type || 'video',
              method: `resolver-${data.method || 'extracted'}`,
              id: data.id || id,
            };
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      /* resolver unavailable — fall through */
    }

    // Fallback: construct embed URL from ID (will still have framing issues)
    if (id) {
      return { src: Rule34VideoEmbed.embedFromId(id), type: 'embed', method: 'derived', id };
    }

    // Last resort: use the URL as-is
    if (Rule34VideoEmbed.isEmbed(url)) {
      return { src: url.href, type: 'embed', method: 'direct', id };
    }

    return { src: url.href, type: 'unknown', method: 'fallback', id: null };
  }

  _remember(key, value) {
    if (this._cache.size >= this.cacheSize) {
      this._cache.delete(this._cache.keys().next().value);
    }
    this._cache.set(key, value);
  }

  /* ── Build the player element ────────────────────────────────── */

  static buildVideo(src, { width = '100%', height = '100%', title = 'Video player', className = '', attrs = {} } = {}) {
    const video = document.createElement('video');
    video.setAttribute('src', src);
    video.setAttribute('controls', '');
    video.setAttribute('preload', 'metadata');
    video.setAttribute('playsinline', '');
    video.setAttribute('title', String(title));
    video.style.width = String(width);
    video.style.height = String(height);
    video.style.maxWidth = '100%';
    video.style.background = '#000';
    if (className) video.setAttribute('class', String(className));

    for (const [name, value] of Object.entries(attrs)) {
      const n = String(name).toLowerCase();
      if (n.startsWith('on') || n === 'src' || n === 'srcdoc') continue;
      video.setAttribute(n, String(value));
    }
    return video;
  }

  static buildIframe(src, { width = '100%', height = '100%', title = 'Video player', className = '', attrs = {} } = {}) {
    const safe = Rule34VideoEmbed.normalize(src);
    if (!safe) throw new TypeError('Rule34VideoEmbed: refusing to embed non-rule34video.com source');

    const iframe = document.createElement('iframe');
    iframe.setAttribute('src', safe.href);
    // Always sandbox: allow scripts to run but block top-navigation
    // (prevents clicks inside the iframe from navigating to R34V)
    iframe.setAttribute('sandbox', 'allow-same-origin allow-scripts allow-popups allow-forms');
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

  /* ── Mount: resolve + build + insert ─────────────────────────── */

  async createPlayer(input, opts = {}) {
    const result = await this.resolve(input);
    let el;

    if (result.type === 'video' || result.type === 'hls' || result.src.startsWith('/api/')) {
      // Direct video file or proxied stream — native <video> element
      el = Rule34VideoEmbed.buildVideo(result.src, opts);
    } else if (result.type === 'embed') {
      // Embed URL — iframe with locked sandbox (no navigation to R34V)
      el = Rule34VideoEmbed.buildIframe(result.src, opts);
    } else {
      // Unknown — try <video> first (better UX than broken iframe)
      el = Rule34VideoEmbed.buildVideo(result.src, opts);
    }

    el.dataset.r34Method = result.method;
    el.dataset.r34Type = result.type;
    if (result.id) el.dataset.r34Id = result.id;
    return { element: el, ...result };
  }

  async mount(container, input, opts = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!(el instanceof Element)) throw new TypeError('Rule34VideoEmbed: invalid container');
    const { element, ...info } = await this.createPlayer(input, opts);
    el.replaceChildren(element);
    el.dispatchEvent(new CustomEvent('r34:mounted', { bubbles: true, detail: { element, ...info } }));
    return element;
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
