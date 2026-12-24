// Inside the pop-out player's frame? Then video, sign-in and outside links open in the full window.
window.__inMini = (function () { try { return window.top !== window && !!window.frameElement && window.frameElement.classList.contains("mini-browse"); } catch (e) { return false; } })();
if (window.__inMini) {
  if (/^\/(watch|auth)/.test(location.pathname)) { document.documentElement.style.visibility = "hidden"; window.top.location.href = location.href; }
  document.documentElement.classList.add("in-mini");
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]"); if (!a || a.target || e.defaultPrevented || e.ctrlKey || e.metaKey) return;
    var u = new URL(a.href, location.href);
    if (/^https?:$/.test(u.protocol) && (u.origin !== location.origin || /^\/(watch|auth)/.test(u.pathname))) { e.preventDefault(); window.top.location.href = u.href; }
  });
}
// Test deployments (*.pages.dev) use a same-origin pass-through, because the API only
// accepts browser calls from the real domain. Ads are off there too (see ads.js).
window.__PREVIEW__ = /\.pages\.dev$/.test(location.hostname) || location.hostname === "localhost";
if (window.__PREVIEW__) { try { var _look = localStorage.getItem("vv_look"); if (_look) document.documentElement.setAttribute("data-look", _look); } catch (e) {} }
window.__API__ = window.__PREVIEW__ ? location.origin + "/testapi" : "https://api.34vault.com";

// ── Bearer-token auth fallback ──────────────────────────────────────────────
// The session cookie is scoped to .34vault.com and shared cross-site with
// SameSite=None so it reaches api.34vault.com from this (different) domain —
// works in Chrome, but Safari's Intelligent Tracking Prevention can silently
// drop or restrict that cross-site cookie regardless of SameSite (this is
// what broke login specifically on mobile). Login/register now also return a
// stateless token; it's stashed here in localStorage (same-origin, untouched
// by any cross-site cookie policy) and attached as an Authorization header on
// every call to the API — patched into the global fetch so every page's
// existing `fetch(...)` calls pick it up with no per-call changes needed.
// Cookie auth still wins server-side when it arrives; this is a fallback for
// when it doesn't.
(function() {
  var TOKEN_KEY = "_v34tok";
  window.__setAuthToken = function(t) { try { if (t) localStorage.setItem(TOKEN_KEY, t); } catch (e) {} };
  window.__clearAuthToken = function() { try { localStorage.removeItem(TOKEN_KEY); } catch (e) {} };
  // Google sign-in returns here with #auth_code=… (see the API's Google callback):
  // swap it once for a bearer token, drop it from the URL, then reload so the
  // page starts signed in.
  var API = window.__API__;
  var HOP_KEY = "_v34sso"; // once per tab: did we already check the shared login?
  function getTok() { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; } }
  function hopDone() { try { return sessionStorage.getItem(HOP_KEY) === "1"; } catch (e) { return true; } }
  function markHop(v) { try { v ? sessionStorage.setItem(HOP_KEY, "1") : sessionStorage.removeItem(HOP_KEY); } catch (e) {} }
  function here() { return location.href.split("#")[0]; }

  // SHARED LOGIN with 34vault.com. The account lives on api.34vault.com; these top-level
  // hops (a normal page visit, so Safari sends the 34vault cookie) carry it across.
  //  • after email/password sign-in here: also sign in 34vault.com, then come back
  window.__ssoAfterLogin = function (next) {
    var dest = new URL(next || "/", location.href).href;
    if (window.__PREVIEW__) { location.href = dest; return Promise.resolve(); }
    return fetch(API + "/api/auth/handoff", { method: "POST", credentials: "include" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && d.code) location.replace(API + "/api/auth/bind?code=" + d.code + "&return=" + encodeURIComponent(dest));
        else location.href = dest;
      }).catch(function () { location.href = dest; });
  };
  //  • sign out here = sign out on 34vault.com too (this browser only)
  window.__ssoLogout = function () {
    var tok = getTok();
    window.__clearAuthToken(); markHop(true);
    if (window.__inMini) { window.top.location.href = "/"; }
    if (window.__PREVIEW__) { location.reload(); return; }
    var back = function () { location.replace(API + "/api/auth/logout-go?return=" + encodeURIComponent(here())); };
    fetch(API + "/api/auth/logout", { method: "POST", credentials: "include", headers: tok ? { Authorization: "Bearer " + tok } : {} })
      .catch(function () {}).then(back, back);
  };

  var h = location.hash || "";
  var m = /[#&]auth_code=([a-f0-9]{64})/.exec(h);
  if (m || /[#&]sso=0/.test(h)) {
    try { history.replaceState(null, "", here()); } catch (e) {}
  }
  if (m) {
    window.__authing = true;   // this load is only a stop on the way in; the page reloads signed in
    // came back from Google sign-in / the shared-login hop: swap the one-time code for a token
    fetch(API + "/api/auth/exchange", {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: m[1] })
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && d.token) { window.__setAuthToken(d.token); location.reload(); } })
      .catch(function () {});
  } else if (!window.__PREVIEW__ && !window.__inMini && !/[#&]sso=0/.test(h) && !hopDone() && !/\/(auth|admin|moderation|sourcing|studio)\.html$/.test(location.pathname)) {
    var tok = getTok();
    if (!tok) {
      // not signed in here yet — ask 34vault once per tab (signed in there → signed in here)
      markHop(true);
      location.replace(API + "/api/auth/sso?return=" + encodeURIComponent(here()));
    } else if (tok.indexOf("s.") !== 0) {
      // older sign-in from before shared login: link it to the 34vault session once
      markHop(true);
      window.__ssoAfterLogin(here());
    }
  }

  var origFetch = window.fetch;
  window.fetch = function(url, opts) {
    try {
      var u = typeof url === "string" ? url : (url && url.url) || "";
      var tok = localStorage.getItem(TOKEN_KEY);
      if (tok && u.indexOf(window.__API__) === 0) {
        opts = opts || {};
        var headers = new Headers(opts.headers || {});
        if (!headers.has("Authorization")) headers.set("Authorization", "Bearer " + tok);
        opts = Object.assign({}, opts, { headers: headers });
      }
    } catch (e) {}
    var p = origFetch.call(this, url, opts);
    try {
      if (/\/api\/me(\?|$)/.test(u) && getTok().indexOf("s.") === 0) {
        p.then(function (r) { if (r.status === 401) { window.__clearAuthToken(); markHop(false); } }, function () {});
      }
    } catch (e) {}
    return p;
  };
})();

// Theme + accent color applied via style attribute on <html>
// This is the ONLY place --accent is defined (removed from shared.css)
// so there's zero specificity conflict on any browser including Safari
(function() {
  var isLight = localStorage.getItem("theme") === "light";

  // Light-theme meta tags (set once; idempotent)
  if (isLight) {
    document.documentElement.setAttribute("data-theme", "light");
    var m = document.querySelector('meta[name="color-scheme"]');
    if (m) m.setAttribute("content", "light");
    var th = document.querySelector('meta[name="theme-color"]');
    if (th) th.setAttribute("content", "#f5f5f7");
  }

  // Build the full <html> style string (theme + accent CSS vars) for an accent color.
  function buildStyles(accent) {
    var c = accent || '#ecba58';
    var R = parseInt(c.slice(1,3),16), G = parseInt(c.slice(3,5),16), B = parseInt(c.slice(5,7),16);
    var dark = '#' + [Math.round(R*.78),Math.round(G*.78),Math.round(B*.78)].map(function(v){ return v.toString(16).padStart(2,'0'); }).join('');
    // Lighter tint of the accent — top stop of the accent gradient. Lighten in HSL
    // (raise lightness, keep/boost saturation) so amber stays a vivid gold instead
    // of washing out toward beige like an RGB blend toward white would.
    var lt = (function(){
      var r=R/255, g=G/255, b=B/255;
      var mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn;
      var l=(mx+mn)/2, s=d===0?0:d/(1-Math.abs(2*l-1)), h=0;
      if(d!==0){
        if(mx===r) h=((g-b)/d)%6; else if(mx===g) h=(b-r)/d+2; else h=(r-g)/d+4;
        h*=60; if(h<0) h+=360;
      }
      l=Math.min(.92, l+.13); s=Math.min(1, s*1.05);
      var C=(1-Math.abs(2*l-1))*s, X=C*(1-Math.abs((h/60)%2-1)), m=l-C/2, rr,gg,bb;
      if(h<60){rr=C;gg=X;bb=0}else if(h<120){rr=X;gg=C;bb=0}else if(h<180){rr=0;gg=C;bb=X}
      else if(h<240){rr=0;gg=X;bb=C}else if(h<300){rr=X;gg=0;bb=C}else{rr=C;gg=0;bb=X}
      return '#'+[rr+m,gg+m,bb+m].map(function(v){ return Math.round(v*255).toString(16).padStart(2,'0'); }).join('');
    })();
    var rgb = R+','+G+','+B;
    // Gradient accents on by default; user can disable in Settings (falls back to solid accent).
    var gradOn = localStorage.getItem('gradientAccents') !== '0';
    var grad = gradOn ? 'linear-gradient(135deg,'+lt+','+c+' 55%,'+dark+')' : c;
    var styles = isLight ? 'color-scheme:light;background:#f5f5f7;' : '';
    styles +=
      '--accent:'+c+';'+
      '--accent2:'+dark+';'+
      '--accent-lt:'+lt+';'+
      '--grad-accent:'+grad+';'+
      '--accent-06:rgba('+rgb+',.06);'+
      '--accent-08:rgba('+rgb+',.08);'+
      '--accent-10:rgba('+rgb+',.1);'+
      '--accent-15:rgba('+rgb+',.15);'+
      '--accent-22:rgba('+rgb+',.22);'+
      '--accent-35:rgba('+rgb+',.35);'+
      '--accent-40:rgba('+rgb+',.4);'+
      '--accent-45:rgba('+rgb+',.45);'+
      '--accent-60:rgba('+rgb+',.6);';
    return styles;
  }

  window.__applyAccent = function (c) { applyAccent(c || "#ecba58"); };
  // Apply an accent color LIVE — updates the CSS vars on <html> in place, no reload.
  function applyAccent(accent) {
    document.documentElement.setAttribute('style', buildStyles(accent));
  }

  // Video-site default is champagne gold (#ecba58) — softer, more premium than the
  // comic site's amber. Users with a custom accent keep theirs.
  applyAccent(localStorage.getItem('accentColor') || '#ecba58');

  // Re-apply when navigating back (browser restores page from cache) — live, no reload.
  window.addEventListener('pageshow', function() {
    applyAccent(localStorage.getItem('accentColor') || '#ecba58');
  });

  // Sync accent color from the server (cross-device). Apply it LIVE instead of doing a
  // full location.reload() — the old reload was what made the homepage flash a set of
  // comics, then blank them and reload, on the first visit for anyone with a custom accent.
  if (!localStorage.getItem('accentColor') && !(window.__PREVIEW__ && localStorage.getItem('vv_sample') === '1')) {
    fetch(window.__API__ + '/api/me', { credentials: 'include' })
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(u) {
        if (u && u.accentColor && u.accentColor !== '#f59e0b' && u.accentColor !== '#ecba58') {
          localStorage.setItem('accentColor', u.accentColor);
          applyAccent(u.accentColor);
        }
      }).catch(function() {});
  }
})();

// Test site: the optional sample account (see sample.js). Must be in place before any page asks who you are.
if (window.__PREVIEW__ && document.readyState === "loading") document.write('<script src="/sample.js?v=1"><\/script>');

// ── Thumbnails, for every page ──────────────────────────────────────────────
// Our own picture first (api.34vault.com/uploads/t/ID.webp). If a request fails: ask
// again, then our picture by video number (old saved lists hold old addresses), then the
// source's own picture, and only then a plain tile. A picture further down the page that
// the browser hasn't asked for yet is NOT a failure: never touch those.
(function () {
  var OWN = "https://api.34vault.com/uploads/t/", SRC = (window.__PREVIEW__ ? "https://34vaultvideo.com" : "") + "/thumb/";
  window.__NOTHUMB = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#171a21"/><path d="M148 72v36l30-18z" fill="#3a404d"/></svg>');
  function num(x) { var m = /^(?:rule34video-)?(\d+)$/.exec(String(x || "")); return m ? m[1] : ""; }
  window.thumbSrc = function (v) {
    var u = (v && v.thumbUrl) || "", at = u.indexOf("rule34video.com/contents/videos_screenshots/");
    if (at > -1) return SRC + u.split("videos_screenshots/")[1];
    if (/^(https?:|\/)/.test(u)) return u;
    var n = num(v && v.sourceId); return n ? OWN + n + ".webp" : window.__NOTHUMB;
  };
  window.__thumbFall = function (img, sid) {
    var q = img.__next;
    if (!q) {
      var now = img.src, n = num(sid) || (/\/(\d{4,})(?:\/|\.webp|\.jpg)(?!.*\/\d{4,}[\/.])/.exec(now) || [])[1];
      img.__first = now; q = img.__next = [];
      if (/^https?:/.test(now) && now.indexOf("/thumb/") < 0) q.push(now + (now.indexOf("?") < 0 ? "?" : "&") + "r=1");
      if (n) { var d = SRC + Math.floor(+n / 1000) * 1000 + "/" + n + "/336x189/"; [OWN + n + ".webp", d + "1.jpg", d + "2.jpg"].forEach(function (u) { if (now.indexOf(u) < 0) q.push(u); }); }
    }
    var u = q.shift();
    if (!u) { img.__gone = true; img.onerror = null; img.src = window.__NOTHUMB; return; }
    if (/[?&]r=1$/.test(u)) setTimeout(function () { img.src = u; }, 900); else img.src = u;
  };
  // Back online: give the ones that gave up another go.
  addEventListener("online", function () {
    document.querySelectorAll("img").forEach(function (i) { if (i.__gone) { i.__gone = false; i.__next = null; i.onerror = function () { window.__thumbFall(i); }; i.src = i.__first; } });
  });
  // A picture that is on screen and still not here after 12 s gets asked for once more.
  setInterval(function () {
    if (document.hidden) return;
    document.querySelectorAll("img.c-img").forEach(function (i) {
      if (i.__kick || (i.complete && i.naturalWidth > 0)) return;
      var r = i.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > innerHeight) { i.__seen = 0; return; }
      if (!i.__seen) { i.__seen = Date.now(); return; }
      if (Date.now() - i.__seen > 12000) { i.__kick = true; window.__thumbFall(i); }
    });
  }, 3000);
})();
