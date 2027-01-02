/* ════════════════════════════════════════════════════════════════════════
   34VaultVideo — MULTI-NETWORK ad engine with PERFORMANCE ROTATION.

   Each ad slot picks a network by weighted-random, where the weight is that
   network's recent eCPM (pulled server-side from every network's reporting API
   and served at /api/ads/weights). Better-earning networks win more slots; a
   10% exploration floor keeps sampling the others so weights stay fresh.

   STATUS: ExoClick is LIVE (zones below, ADS_ENABLED=true on index + watch).
   The other networks are still dark — they fire only once their ids are filled in.

   TO ADD A NETWORK:
   1. Create zones/spots for the site, paste IDs into AD_CONFIG. For ExoClick copy
      the ins class AND the ad-provider host per zone — both vary by zone.
   2. Any network without a first-class block (Adsterra, HilltopAds, …): paste
      the "get code" snippet into raw[placement] (display/native) or popunder[]
      (popunder) or headSnippets[] (site-wide tags).
   3. Add the reporting API keys on the backend (EXOCLICK_API_TOKEN, …) so the
      dashboard + performance rotation get real numbers.

   A unit fires only if ADS_ENABLED && its network enabled && its id/snippet set.
   Everything empty = nothing loads. Safe to ship as-is.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  // Test site: never load real ads there (unapproved domain = invalid traffic).
  // Draw labelled boxes instead, so the layout can still be judged.
  if (window.__PREVIEW__) {
    var demo = function (id) { var e = document.getElementById(id); if (e) { e.innerHTML = '<div class="ad-demo">Ad goes here on the live site</div>'; e.style.display = "block"; } };
    window.injectMultiformat = window.injectBanner = window.injectRecommendationWidget = window.injectOutstreamVideo = demo;
    window.__adsReady = true;
    window.onAdsReady = function (fn) { fn(); };
    (window.__adsCbs || []).forEach(function (fn) { try { fn(); } catch (e) {} });
    return;
  }
  window.AD_CONFIG = window.AD_CONFIG || {
    primary: "exoclick",                        // network favored for every slot until real eCPM data exists
    // ExoClick — publisher account "34vault", site 34vaultvideo (site id 1108842).
    // Zones live at Sites & Zones → Zones; cls/host are copied from each zone's HTML tag.
    exoclick: {
      enabled: true, class: "eas6a97888e2", host: "a.magsrv.com",
      zones: {
        multiformat:  { id: "6003904", cls: "eas6a97888e38" },  // Multi-Format: 300x250 banner + native compete
        native:       { id: "6003896", cls: "eas6a97888e20" },  // Recommendation Widget, 2x2 desktop / 1x2 mobile
        outstream:    { id: "6003898", cls: "eas6a97888e37" },  // Outstream Video, responsive, hides 1h once closed
        // Mobile Fullpage: live, shown from the 2nd pageview, at most once per 15 minutes.
        interstitial: { id: "6003902", cls: "eas6a97888e33", host: "a.pemsrv.com" },
        slider:       ""                                        // no zone; nothing in ads.js serves this slot
      }
    },
    trafficstars: { enabled: true, spots: { popunder: "", video: "", native: "" }, popCount: 3, popWindow: 1800 },
    juicyads: { enabled: true, zones: { multiformat: "", native: "" } },
    // Per-placement raw tags from ANY other network. Either a snippet string, OR an
    // object { networkKey: "<snippet>" } to run several — each weighted by performance
    // when the key matches a reporting-network name (e.g. adsterra, hilltopads).
    raw: { outstream: "", multiformat: {}, native: {} },
    // Site-wide, NON-popunder tags (verification, one social bar). Fires all. No pops here.
    headSnippets: [],
    // Popunder — engine fires EXACTLY ONE (never stack). TrafficStars auto-included when
    // its spot is set; add others as { net:"juicyads", html:"<pop code>" }.
    // ExoClick popunders run through ExoClick's own popunder script (popunder1000.js),
    // configured by the ad_* settings in exoPop() below. One zone per device.
    popunder: [
      { net: "exoclick", zid: "6152170", device: "desktop", exo: true },
      { net: "exoclick", zid: "6152166", device: "mobile",  exo: true }
    ]
  };
  var CFG = window.AD_CONFIG;
  var API = window.__API__ || "";
  var KW_DEFAULT = "hentai,rule34,video,porn,anime,adult,nsfw,cartoon,ai,3d,animation,manga,ecchi,waifu,cosplay,fanart,gaming,genshin,pokemon,furry,overwatch,league of legends,valorant,fortnite,naruto,one piece,dragon ball,bleach,jujutsu kaisen,demon slayer,attack on titan,my hero academia,spy x family,chainsaw man,nier automata,final fantasy,resident evil,zelda,metroid,palworld,honkai,fate,touhou,azur lane,blue archive,nikke,arknights,girls frontline,goddess of victory,solo leveling,cyberpunk,elden ring,baldurs gate,street fighter,tekken,dead or alive,senran kagura,to love ru,high school dxd,konosuba,re zero,mushoku tensei,goblin slayer,monster musume,interspecies reviewers,milf,teen,mature,bbw,ebony,latina,asian,redhead,blonde,brunette,big tits,big ass,thicc,petite,tentacle,monster,futanari,yaoi,yuri,femboy,tomboy,succubus,elf,demon,angel,maid,schoolgirl,nurse,witch,catgirl,bunny girl,fox girl,dragon girl,slime girl,robot girl,android,mecha,neko,kemono,anthro,scalie,bara,cub-free,sfw teaser,suggestive,explicit,uncensored,censored,blowjob,creampie,anal,gangbang,threesome,solo,couple,group,bondage,domination,submission,cosplay porn,parody,fan animation,sfm,blender,mmd,koikatsu,honey select,daz3d,unreal engine,unity,ai generated,stable diffusion,novelai,midjourney,comfyui,live2d,vtuber,hololive,nijisanji,vshoujo,ironmouse,projekt melody,zentreya,twitch,streaming,tiktok,instagram,twitter,reddit,discord,telegram,onlyfans,fansly,patreon,premium,free,hd,4k,1080p,60fps,short clip,full video,compilation,amv,edit,loop,sound,asmr,voice acting,dubbed,subbed,raw";
  function kw(x) { var b = window.AD_KEYWORDS || KW_DEFAULT; return x ? x + "," + b : b; }
  var onReader = /watch/.test(location.pathname);

  var NET_LABEL = { exoclick: "ExoClick", trafficstars: "TrafficStars", juicyads: "JuicyAds", adsterra: "Adsterra", hilltopads: "HilltopAds", clickadu: "Clickadu", eroadvertising: "EroAdvertising", raw: "House", house: "House" };
  // eCPM-ratio weight for a candidate, preferring its SPECIFIC zone (native vs native,
  // popunder vs popunder) over the network average. No data yet → favor the incumbent.
  function weightOf(net, zid) {
    var W = window.__adWeights, l = NET_LABEL[net] || net;
    if (W) {
      if (zid && W.zones) { var zk = l + "|" + zid; if (zk in W.zones) return Math.max(0.02, W.zones[zk]); }
      if (W.networks && (l in W.networks)) return Math.max(0.02, W.networks[l]);
    }
    return net === (CFG.primary || "exoclick") ? 1 : 0.35;
  }

  // ─────────── generic raw-snippet injector (executes <script> tags) ───────────
  function execScripts(root) {
    var olds = root.querySelectorAll("script");
    for (var i = 0; i < olds.length; i++) {
      var o = olds[i], n = document.createElement("script");
      for (var a = 0; a < o.attributes.length; a++) n.setAttribute(o.attributes[a].name, o.attributes[a].value);
      if (!o.src) n.textContent = o.textContent;
      o.parentNode.replaceChild(n, o);
    }
  }
  function injectRaw(elId, html) {
    if (!html) return false;
    var el = document.getElementById(elId); if (!el) return false;
    var box = document.createElement("div"); box.innerHTML = html; el.appendChild(box); execScripts(box);
    el.style.display = "block"; return true;
  }
  function injectBody(html) { if (!html) return; var b = document.createElement("div"); b.innerHTML = html; document.body.appendChild(b); execScripts(b); }

  // ─────────── ExoClick ───────────
  var exo = CFG.exoclick || {};
  // A zone entry is either "6003904" or {id, cls, host}. ExoClick issues a DIFFERENT
  // ins class per zone AND serves some formats from a different provider host
  // (fullpage interstitial comes from pemsrv, the rest from magsrv), so both are
  // per-zone. Copy them verbatim from the zone's "Your Zone HTML Tag" panel.
  function exoZone(fmt) {
    var z = exo.zones && exo.zones[fmt];
    if (!z) return null;
    var o = typeof z === "string" ? { id: z } : z;
    if (!o.id) return null;
    return { id: o.id, cls: o.cls || exo.class, host: o.host || exo.host || "a.magsrv.com" };
  }
  function exoOn(fmt) { return exo.enabled && !!exoZone(fmt); }
  function exoZid(fmt) { var z = exoZone(fmt); return z && z.id; }   // for eCPM weighting
  function exoProvider(host) {
    host = host || "a.magsrv.com";
    if (document.querySelector('script[src="https://' + host + '/ad-provider.js"]')) return;
    var s = document.createElement("script"); s.async = true; s.src = "https://" + host + "/ad-provider.js"; s.referrerPolicy = "strict-origin-when-cross-origin"; document.head.appendChild(s);
  }
  function exoServe() { (window.AdProvider = window.AdProvider || []).push({ serve: {} }); }
  // Keep 250px free while an ad loads and give it back after 7 s if nothing came. If the ad turns up
  // later than that (slow phone connection) show it: it is already counted, so it must be visible.
  function holdSpace(el) {
    function filled() { return !!el.querySelector("iframe,video,img") || el.getBoundingClientRect().height >= 60; }
    el.style.minHeight = "250px";
    setTimeout(function () {
      el.style.minHeight = "";
      if (filled()) return;
      el.style.display = "none";
      if (!window.MutationObserver) return;
      var mo = new MutationObserver(function () {
        el.style.display = "block";
        if (filled()) mo.disconnect(); else el.style.display = "none";
      });
      mo.observe(el, { childList: true, subtree: true });
    }, 7000);
  }
  // Six-digit Sub IDs, so ExoClick's report shows what each spot on the site earns (group by "Sub ID").
  function subOf(el) {
    var id = el.id, n = +(/(\d+)$/.exec(id) || [0, 0])[1];
    if (/^watchAdSlot/.test(id)) return 200000;
    if (/^relatedAdSlot/.test(id)) return 210000 + n;
    if (/^artistsAd/.test(id)) return 300000 + n;
    return 100000 + Math.min(99, Math.max(0, [].indexOf.call(document.querySelectorAll(".grid > .ad-row"), el)));  // home: 1st, 2nd, 3rd spot on the page
  }
  function exoIns(elId, fmt, keywords) {
    var z = exoZone(fmt);
    if (!exo.enabled || !z) return false;
    var el = document.getElementById(elId); if (!el) return false;
    exoProvider(z.host);
    var ins = document.createElement("ins");
    ins.className = z.cls;
    ins.dataset.zoneid = z.id;
    ins.dataset.sub = String(subOf(el));
    // No data-block-ad-types here on purpose: "0" means "block nothing", which would
    // override the zone's own filters (High CTR Elements is blocked there) and let
    // deceptive creatives back in. Let the panel settings govern.
    ins.dataset.keywords = kw(keywords);
    if (fmt === "native") ins.setAttribute("data-ad_tags", kw(keywords));
    el.appendChild(ins);
    el.style.display = "block"; el.style.width = "100%"; el.style.maxWidth = el.style.maxWidth || "540px"; el.style.margin = "16px auto";
    // Hold the space while it loads, so the page doesn't jump under someone's finger; give it back if nothing comes.
    if (fmt !== "interstitial") holdSpace(el);
    exoServe(); return true;
  }

  // ─────────── TrafficStars ───────────
  var ts = CFG.trafficstars || {};
  function tsOn(fmt) { return ts.enabled && ts.spots && ts.spots[fmt]; }
  function tsPopunder() {
    if (!tsOn("popunder")) return false;
    if (document.querySelector('script[data-ts-spot="' + ts.spots.popunder + '"]')) return true;
    var p = document.createElement("script");
    p.src = "//cdn.tsyndicate.com/sdk/v1/p.js"; p.async = true; p.defer = true;
    p.setAttribute("data-ts-spot", ts.spots.popunder);
    p.setAttribute("data-ts-count", String(ts.popCount || 3));
    p.setAttribute("data-ts-session-duration", String(ts.popWindow || 1800));
    p.setAttribute("data-ts-subid", location.hostname);
    document.head.appendChild(p); return true;
  }
  function tsVideo(elId) {
    if (!tsOn("video")) return false;
    var el = document.getElementById(elId); if (!el) return false;
    var cid = "ts_v_" + (el.id || "x") + "_" + el.children.length;
    var d = document.createElement("div"); d.id = cid; el.appendChild(d);
    var s = document.createElement("script"); s.async = true; s.src = "//cdn.tsyndicate.com/sdk/v1/outstream.video.js";
    s.onload = function () { try { window.TSOutstream && window.TSOutstream.init({ spot: ts.spots.video, container: cid }); } catch (e) {} };
    document.head.appendChild(s); el.style.display = "block"; return true;
  }
  function tsNative(elId) {
    if (!tsOn("native")) return false;
    var el = document.getElementById(elId); if (!el || el.querySelector("[data-ts-spot]")) return false;
    var s = document.createElement("script"); s.async = true; s.src = "https://cdn.tsyndicate.com/sdk/v1/ms.js";
    s.setAttribute("data-ts-spot", ts.spots.native); el.appendChild(s); el.style.display = "block"; return true;
  }

  // ─────────── JuicyAds ───────────
  var ja = CFG.juicyads || {};
  function jaOn(fmt) { return ja.enabled && ja.zones && ja.zones[fmt]; }
  function jaLoad() {
    if (document.querySelector('script[src*="poweredby.jads.co"]')) return;
    var s = document.createElement("script"); s.async = true; s.setAttribute("data-cfasync", "false"); s.src = "https://poweredby.jads.co/js/jads.js"; document.head.appendChild(s);
  }
  function jaIns(elId, fmt) {
    if (!jaOn(fmt)) return false;
    var el = document.getElementById(elId); if (!el) return false;
    jaLoad();
    var ins = document.createElement("ins"); ins.id = ja.zones[fmt]; el.appendChild(ins);
    el.style.display = "block"; el.style.margin = "16px auto";
    (window.adsbyjuicy = window.adsbyjuicy || []).push({ adzone: ja.zones[fmt] });
    return true;
  }

  // ─────────── weighted mediation ───────────
  function rawCands(fmt) {
    var v = CFG.raw && CFG.raw[fmt]; if (!v) return [];
    if (typeof v === "string") return v ? [{ net: "raw", html: v }] : [];
    return Object.keys(v).filter(function (k) { return v[k]; }).map(function (k) { return { net: k, html: v[k] }; });
  }
  function serveWeighted(elId, cands) {
    var pool = cands.filter(Boolean).map(function (c) {
      if (c.run) return c;
      var html = c.html; return { net: c.net, run: function () { return injectRaw(elId, html); } };
    });
    pool.forEach(function (c) { c.__k = Math.pow(Math.random(), 1 / weightOf(c.net, c.zid)); }); // Efraimidis–Spirakis weighted order
    pool.sort(function (a, b) { return b.__k - a.__k; });
    for (var i = 0; i < pool.length; i++) { try { if (pool[i].run()) return true; } catch (e) {} }
    return false;
  }

  window.injectMultiformat = function (elId, sub, keywords) {
    serveWeighted(elId, [
      { net: "exoclick", zid: exoZid("multiformat"), run: function () { return exoIns(elId, "multiformat", keywords); } },
      { net: "juicyads", zid: ja.zones && ja.zones.multiformat, run: function () { return jaIns(elId, "multiformat"); } }
    ].concat(rawCands("multiformat")));
  };
  window.injectBanner = window.injectMultiformat;
  window.injectRecommendationWidget = function (elId, sub, keywords) {
    serveWeighted(elId, [
      { net: "exoclick", zid: exoZid("native"), run: function () { return exoIns(elId, "native", keywords); } },
      { net: "juicyads", zid: ja.zones && ja.zones.native, run: function () { return jaIns(elId, "native"); } },
      { net: "trafficstars", zid: ts.spots && ts.spots.native, run: function () { return tsNative(elId); } }
    ].concat(rawCands("native")));
  };
  window.injectOutstreamVideo = function (elId, sub, keywords) {
    serveWeighted(elId, [
      { net: "exoclick", zid: exoZid("outstream"), run: function () { return exoIns(elId, "outstream", keywords); } },
      { net: "trafficstars", zid: ts.spots && ts.spots.video, run: function () { return tsVideo(elId); } }
    ].concat(rawCands("outstream")));
  };
  window.injectTSVideo = function (elId) {
    serveWeighted(elId, [
      { net: "trafficstars", zid: ts.spots && ts.spots.video, run: function () { return tsVideo(elId); } },
      { net: "exoclick", zid: exoZid("outstream"), run: function () { return exoIns(elId, "outstream"); } }
    ].concat(rawCands("outstream")));
  };
  window.injectTSNative = function (elId) { tsNative(elId); };
  window.injectRawSnippet = injectRaw;

  // Native ad styled as a video card — blends into the grid
  window.injectNativeCard = function (elId, sub, keywords) {
    var el = document.getElementById(elId); if (!el) return;
    el.classList.add("ad-card");
    serveWeighted(elId, [
      { net: "exoclick", zid: exoZid("native"), run: function () { return exoIns(elId, "native", keywords); } },
      { net: "juicyads", zid: ja.zones && ja.zones.native, run: function () { return jaIns(elId, "native"); } },
      { net: "trafficstars", zid: ts.spots && ts.spots.native, run: function () { return tsNative(elId); } }
    ].concat(rawCands("native")));
  };

  // Promotional Content section — native ads in a labeled grid (like hdporncomics)
  window.injectPromoSection = function (parentId, keywords) {
    var parent = document.getElementById(parentId); if (!parent) return;
    var section = document.createElement("div");
    section.className = "promo-section";
    section.innerHTML = '<h3>Promotional Content</h3><div class="promo-grid" id="' + parentId + '_promoGrid"></div>';
    parent.appendChild(section);
    var grid = section.querySelector(".promo-grid");
    // Inject 2 native ad slots styled as content cards
    for (var i = 0; i < 2; i++) {
      var slot = document.createElement("div");
      slot.className = "ad-native";
      slot.id = parentId + "_promo" + i;
      grid.appendChild(slot);
      (function (sid) {
        serveWeighted(sid, [
          { net: "exoclick", zid: exoZid("native"), run: function () { return exoIns(sid, "native", keywords); } },
          { net: "trafficstars", zid: ts.spots && ts.spots.native, run: function () { return tsNative(sid); } }
        ].concat(rawCands("native")));
      })(slot.id);
    }
  };
  window.lazyInject = function (elId, fn) {
    var el = document.getElementById(elId); if (!el) return;
    if (!window.IntersectionObserver) return fn();
    var o = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { o.disconnect(); fn(); } }, { rootMargin: "400px" });
    o.observe(el);
  };

  // ─────────── popunder: ONE network per page, ExoClick's own script ───────────
  // Settings (owner's decision, 2026-12-29): any click fires it, the player included,
  // never while a video is fullscreen, at most one per visitor every POP_EVERY_MIN minutes.
  var POP_EVERY_MIN = 5;
  function isMobile() { return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768; }
  function inFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement); }
  function exoPop(zid) {
    if (window.__exoPopLoaded) return true;
    window.__exoPopLoaded = true;
    window.ad_idzone = String(zid);
    window.ad_popup_fallback = false;
    window.ad_popup_force = false;
    window.ad_chrome_enabled = true;
    window.ad_new_tab = false;
    window.ad_frequency_period = POP_EVERY_MIN;   // minutes
    window.ad_frequency_count = 1;
    window.ad_trigger_method = 1;                 // 1 = a click anywhere on the page
    window.ad_trigger_delay = 0;
    window.ad_capping_enabled = true;
    window.ad_tags = kw();
    window.ad_should_fire = function () { return !inFullscreen(); };
    var s = document.createElement("script");
    s.type = "application/javascript"; s.src = "https://a.pemsrv.com/popunder1000.js"; s.referrerPolicy = "strict-origin-when-cross-origin";
    document.body.appendChild(s);
    return true;
  }

  function firePopunder() {
    var cands = [];
    if (tsOn("popunder")) cands.push({ net: "trafficstars", zid: ts.spots.popunder, run: tsPopunder });
    var mobile = isMobile();
    (CFG.popunder || []).forEach(function (p) {
      if (!p) return;
      if (p.net === "trafficstars") return;                 // already handled above
      if (p.device === "desktop" && mobile) return;
      if (p.device === "mobile" && !mobile) return;
      if (p.exo) cands.push({ net: "exoclick", zid: p.zid, run: function () { return exoPop(p.zid); } });
      else if (p.html) cands.push({ net: p.net || "house", zid: p.zid, run: function () { injectBody(p.html); return true; } });
    });
    if (!cands.length) return;
    cands.forEach(function (c) { c.__k = Math.pow(Math.random(), 1 / weightOf(c.net, c.zid)); });
    cands.sort(function (a, b) { return b.__k - a.__k; });
    for (var i = 0; i < cands.length; i++) { try { if (cands[i].run()) return; } catch (e) {} }
  }

  function loadWeights() {
    if (!API) return;
    fetch(API + "/api/ads/weights").then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && d.weights) window.__adWeights = d.weights; }).catch(function () {});
  }

  // ─────────── boot ───────────
  function boot() {
    if (!window.ADS_ENABLED) return;
    // Waiting unseen under a playing video (see mini.js): ask for no ads until someone is really looking at this page.
    try { if (window.__inMini && window.top.__peek) { window.__go = function () { window.__go = null; boot(); }; return; } } catch (e) {}
    loadWeights();
    ["multiformat", "native", "outstream", "interstitial"].forEach(function (f) {
      var z = exo.enabled && exoZone(f); if (z) exoProvider(z.host);   // warm each host in use
    });
    firePopunder();
    (CFG.headSnippets || []).forEach(injectBody);
    if (exoOn("interstitial") && !onReader && window.innerWidth < 900) {
      var pv = 0; try { pv = (parseInt(sessionStorage.getItem("_pv"), 10) || 0) + 1; sessionStorage.setItem("_pv", String(pv)); } catch (e) {}
      var last = 0; try { last = parseInt(localStorage.getItem("_fsT"), 10) || 0; } catch (e) {}
      if (pv >= 2 && (Date.now() - last) > 300000) {  // 5 min cooldown (was 15 min)
        try { localStorage.setItem("_fsT", String(Date.now())); } catch (e) {}
        var el = document.createElement("div"); el.id = "_fsm"; el.style.display = "none"; document.body.appendChild(el);
        setTimeout(function () { exoIns("_fsm", "interstitial"); }, 2500);
      }
    }
    window.__adsReady = true;
    (window.__adsCbs || []).forEach(function (fn) { try { fn(); } catch (e) {} });
  }
  window.__adsCbs = window.__adsCbs || [];
  window.onAdsReady = function (fn) { if (window.__adsReady) fn(); else window.__adsCbs.push(fn); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();

/* ═══ PRE-ROLL (VAST 2/3) ═══════════════════════════════════════════════════
   ExoClick In-Stream zone 6003918. The ad plays in its OWN <video>, laid over the
   real player, so none of the real player's handlers (stream fallback, up-next,
   view counting) ever see it. The VAST is fetched when the page loads; when the
   viewer presses play we pause the film, run the ad inside that same tap (so it
   may play with sound), then hand back. No fill, a slow or broken ad, or the
   viewer skipping: the film starts at once. Never blocks playback for more than
   the ad itself; a stalled ad is abandoned after 6 s.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  var PREROLL_ZONE = "6003918";
  function vastUrl() { return window.__TEST_PREROLL__ || "https://s.magsrv.com/v1/vast.php?idzone=" + PREROLL_ZONE + "&ref=" + encodeURIComponent(location.hostname) + "&kw=" + encodeURIComponent(window.AD_KEYWORDS || KW_DEFAULT) + "&cb=" + Date.now(); }
  function ping(u) { if (u) { try { new Image().src = String(u).trim(); } catch (e) {} } }
  function txt(n) { return n ? String(n.textContent || "").trim() : ""; }
  function secs(t) { var m = /^(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(String(t || "").trim()); return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : NaN; }

  // Fetch and flatten VAST (follows up to 3 wrappers, collecting their trackers).
  async function loadVast(url, depth, acc) {
    acc = acc || { impressions: [], errors: [], tracking: {}, clicks: [] };
    if (depth > 3) return null;
    var r = await fetch(url, { credentials: "include" });
    if (!r.ok) return null;
    var x = new DOMParser().parseFromString(await r.text(), "text/xml");
    var ad = x.querySelector("Ad"); if (!ad) return null;
    ad.querySelectorAll("Impression").forEach(function (n) { acc.impressions.push(txt(n)); });
    ad.querySelectorAll("Error").forEach(function (n) { acc.errors.push(txt(n)); });
    ad.querySelectorAll("Linear TrackingEvents Tracking").forEach(function (n) {
      var ev = n.getAttribute("event"); (acc.tracking[ev] = acc.tracking[ev] || []).push(txt(n));
      // ExoClick uses <Tracking event="progress" offset="00:00:10.000"> for video views
      if (ev === "progress") {
        var off = n.getAttribute("offset") || "";
        var offSec = 0;
        var hms = /(\d+):(\d+):([\d.]+)/.exec(off);
        if (hms) offSec = (+hms[1]) * 3600 + (+hms[2]) * 60 + parseFloat(hms[3]);
        else if (/%$/.test(off)) offSec = -parseFloat(off); // negative = percentage, resolved at runtime
        (acc.progress = acc.progress || []).push({ offset: offSec, url: txt(n), fired: false });
      }
    });
    ad.querySelectorAll("Linear VideoClicks ClickTracking").forEach(function (n) { acc.clicks.push(txt(n)); });
    var wrap = ad.querySelector("Wrapper VASTAdTagURI");
    if (wrap) return loadVast(txt(wrap), depth + 1, acc);
    var lin = ad.querySelector("InLine Linear"); if (!lin) return null;
    var files = Array.prototype.slice.call(lin.querySelectorAll("MediaFile")).filter(function (m) {
      return /video\/mp4/i.test(m.getAttribute("type") || "") && txt(m);
    });
    if (!files.length) return null;
    files.sort(function (a, b) { return Math.abs((+a.getAttribute("width") || 0) - 854) - Math.abs((+b.getAttribute("width") || 0) - 854); });
    var so = lin.getAttribute("skipoffset") || "";
    acc.media = txt(files[0]);
    acc.duration = secs(txt(lin.querySelector("Duration")));
    acc.skipAfter = /%$/.test(so) ? (acc.duration || 0) * parseFloat(so) / 100 : secs(so);
    acc.clickThrough = txt(lin.querySelector("VideoClicks ClickThrough"));
    return acc;
  }
  function fire(ad, ev) { (ad.tracking[ev] || []).forEach(ping); }

  window.setupPreroll = function (vid) {
    if (window.__PREVIEW__ && !window.__TEST_PREROLL__) return;
    if (!window.ADS_ENABLED || !vid || vid.__preroll) return;
    vid.__preroll = true;
    var ad = null, done = false, answered = false, asked = null;
    function ask() {
      return asked || (asked = loadVast(vastUrl(), 0).then(function (a) { ad = a; answered = true; return !!a; }).catch(function () { answered = true; return false; }));
    }
    // An ad on every video that is opened (owner's decision, 2026-12-24). Zone 6003918 has no
    // frequency cap either ("show every page"). The promise lets autoplay wait for the answer.
    vid.__prerollReady = ask();
    function onPlay() {
      if (done) return;
      done = true;
      vid.removeEventListener("play", onPlay, true);
      if (answered) {
        if (!ad || !ad.media) return;             // no fill: the film just plays
        vid.pause(); runAd(vid, ad); return;
      }
      // Play was pressed before the ad's answer came back. Hold the film for a moment
      // rather than lose the ad for this video; after 1.5 s the film starts regardless.
      var shell = vid.parentElement, over = false;
      function hold() { if (!over) vid.pause(); }
      vid.__adRunning = true; vid.pause(); vid.addEventListener("play", hold, true);
      var spin = setTimeout(function () { shell.classList.add("wait"); }, 60), late = setTimeout(go, 1500);
      function go() {
        if (over) return; over = true;
        clearTimeout(late); clearTimeout(spin); shell.classList.remove("wait");
        vid.removeEventListener("play", hold, true); vid.__adRunning = false;
        if (ad && ad.media) runAd(vid, ad); else vid.play().catch(function () {});
      }
      ask().then(go);
    }
    vid.addEventListener("play", onPlay, true);
  };

  function runAd(vid, ad) {
    var shell = vid.parentElement;
    if (getComputedStyle(shell).position === "static") shell.style.position = "relative";
    var box = document.createElement("div");
    box.style.cssText = "position:absolute;inset:0;z-index:50;background:#000;display:flex;align-items:center;justify-content:center";
    var av = document.createElement("video");
    av.setAttribute("playsinline", ""); av.playsInline = true; av.preload = "auto";
    av.style.cssText = "width:100%;height:100%;object-fit:contain;cursor:pointer";
    av.src = ad.media;
    var label = document.createElement("div");
    label.style.cssText = "position:absolute;left:10px;top:10px;font:700 12px system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.6);padding:4px 8px;border-radius:6px";
    label.textContent = "Ad";
    var skip = document.createElement("button");
    skip.type = "button";
    skip.style.cssText = "position:absolute;right:10px;bottom:56px;font:800 13px system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.75);border:1px solid rgba(255,255,255,.5);border-radius:8px;padding:9px 14px;cursor:pointer";
    var unmute = document.createElement("button");
    unmute.type = "button"; unmute.textContent = "Tap for sound";
    unmute.style.cssText = "position:absolute;left:10px;bottom:56px;font:700 12px system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.75);border:1px solid rgba(255,255,255,.4);border-radius:8px;padding:8px 12px;cursor:pointer;display:none";
    box.appendChild(av); box.appendChild(label); box.appendChild(skip); box.appendChild(unmute);
    shell.appendChild(box);
    vid.__adRunning = true; // flag for watch.html's runPreroll wrapper
    // Block any film play() during the ad (source fallbacks, keyboard, media keys)
    function blockFilm() { if (!finished) { vid.pause(); } }
    vid.addEventListener("play", blockFilm, true);

    var finished = false, started = false, q = {};
    var skipAt = isFinite(ad.skipAfter) && ad.skipAfter >= 0 ? ad.skipAfter : 10;
    skipAt = Math.max(skipAt, 10);  // 10s minimum: ExoClick counts video_view at 10s (progress beacon). Do not lower: that is what gets paid.
    // Clamp to actual media duration once known (declared duration can be wrong)
    av.addEventListener("loadedmetadata", function () {
      if (av.duration && av.duration < skipAt) skipAt = av.duration;
    });
    function finish(ev) {
      if (finished) return; finished = true;
      vid.__adRunning = false;
      vid.removeEventListener("play", blockFilm, true); // allow film to play again
      if (ev) fire(ad, ev);
      clearTimeout(stall);
      try { av.pause(); av.removeAttribute("src"); av.load(); } catch (e) {}
      box.remove();
      vid.play().catch(function () {});
    }
    var stall = setTimeout(function () { if (!started) { ad.errors.forEach(function (u) { ping(String(u).replace("[ERRORCODE]", "402")); }); finish(); } }, 6000);
    function updateSkip() {
      var left = Math.ceil(skipAt - (av.currentTime || 0));
      if (left > 0) { skip.textContent = "Skip in " + left; skip.disabled = true; skip.style.opacity = ".7"; }
      else { skip.textContent = "Skip ad >"; skip.disabled = false; skip.style.opacity = "1"; }
    }
    updateSkip();
    av.addEventListener("playing", function () {
      if (started) return; started = true; clearTimeout(stall);
      ad.impressions.forEach(ping); fire(ad, "creativeView"); fire(ad, "start");
    });
    av.addEventListener("timeupdate", function () {
      updateSkip();
      var d = av.duration || ad.duration; if (!d) return;
      var f = av.currentTime / d;
      if (f >= .25 && !q.a) { q.a = 1; fire(ad, "firstQuartile"); }
      if (f >= .5 && !q.b) { q.b = 1; fire(ad, "midpoint"); }
      if (f >= .75 && !q.c) { q.c = 1; fire(ad, "thirdQuartile"); }
      // Fire progress beacons (ExoClick uses offset="00:00:10" for video_view)
      if (ad.progress) {
        for (var i = 0; i < ad.progress.length; i++) {
          var p = ad.progress[i];
          if (p.fired) continue;
          var target = p.offset < 0 ? d * (-p.offset / 100) : p.offset; // negative = percentage
          if (av.currentTime >= target) { p.fired = true; ping(p.url); }
        }
      }
    });
    av.addEventListener("ended", function () { finish("complete"); });
    av.addEventListener("error", function () { ad.errors.forEach(function (u) { ping(String(u).replace("[ERRORCODE]", "405")); }); finish(); });
    skip.addEventListener("click", function (e) { e.stopPropagation(); if (!skip.disabled) finish("skip"); });
    unmute.addEventListener("click", function (e) { e.stopPropagation(); av.muted = false; unmute.style.display = "none"; fire(ad, "unmute"); });
    av.addEventListener("click", function (e) {
      e.stopPropagation(); // don't bubble to box handler
      if (av.paused && !av.ended) { av.play().catch(function () {}); return; } // resume after pause
      if (ad.clickThrough) { ad.clicks.forEach(ping); window.open(ad.clickThrough, "_blank", "noopener"); av.pause(); }
    });
    av.addEventListener("pause", function () { if (!finished && !av.ended) { label.textContent = "Ad - tap to resume"; } });
    av.addEventListener("playing", function () { label.textContent = "Ad"; }); // reset after resume
    box.addEventListener("click", function () { if (av.paused && !av.ended) av.play().catch(function () {}); });
    // Same tap as the viewer's play press, so sound is normally allowed. If the
    // browser refuses, play muted with a "tap for sound" button.
    av.play().catch(function () {
      av.muted = true; unmute.style.display = "";
      av.play().catch(function () { finish(); });
    });
  }
})();
