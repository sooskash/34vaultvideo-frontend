/* Builds the header, phone tab bar and Shuffle for every public page.
   Loaded right after <div id="siteHeader">, so the ids below exist before page scripts run. */
(function(){
  var API=window.__API__||"", path=location.pathname.replace(/\.html$/,"").replace(/^\//,"")||"index";
  var saved=/[?&]saved=1/.test(location.search);
  var DIAL='<svg class="dial" viewBox="0 0 48 48" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="24" cy="24" r="18" stroke-width="4.5" stroke-dasharray="2.2 7.225"/><circle cx="24" cy="24" r="11.5" stroke-width="3"/><path d="M24 24V9.5M24 24l12.5 7.2M24 24l-12.5 7.2" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="24" r="3.6" fill="currentColor" stroke="none"/></svg>';
  function ico(p){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>'; }
  window.__DIAL=DIAL;
  function cur(on){ return on?' aria-current="page"':''; }

  var head=document.getElementById("siteHeader");
  if(head){
    head.outerHTML='<header class="site-head"><div class="site-head-in">'+
      '<a class="wordmark" href="/" aria-label="34Vault video home">34<b>Vault</b><small>video</small></a>'+
      '<nav class="head-nav" aria-label="Main">'+
        '<a href="/"'+cur(path==="index"&&!saved)+'>Videos</a>'+
        '<a href="artists.html"'+cur(path==="artists")+'>Artists</a>'+
        '<a href="/?saved=1"'+cur(saved)+'>Saved</a>'+
        '<a href="request.html"'+cur(path==="request")+'>Requests</a>'+
        '<a href="upload.html"'+cur(path==="upload")+'>Upload</a>'+
        '<a href="https://34vault.com/">Comics</a></nav>'+
      '<button type="button" class="search-open" id="searchOpen" aria-label="Search">'+ico('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>')+'</button>'+
      '<form class="search-wrap" id="searchForm" role="search" action="/"><button type="button" class="search-close" id="searchClose" aria-label="Close search">'+ico('<path d="m14.5 5-7 7 7 7"/>')+'</button>'+ico('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>')+
        '<input class="search-input" id="searchInput" name="q" type="search" enterkeyhint="search" placeholder="Search videos" aria-label="Search videos" autocomplete="off">'+
        '<button class="search-x" id="searchX" type="button" aria-label="Clear search">'+ico('<path d="M5 5l14 14M19 5 5 19"/>')+'</button>'+
        '<div class="sugg" id="sugg"></div></form>'+
      '<button class="shuffle-btn" type="button" data-shuffle>'+DIAL+'Shuffle</button>'+
      '<div class="bell" id="bellBtn" style="display:none" role="button" tabindex="0" aria-label="Notifications">'+ico('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>')+
        '<span class="bell-n" id="bellN" style="display:none">0</span><div class="bell-panel" id="bellPanel"></div></div>'+
      '<div id="acctMount"></div></div></header>';
    var bs=document.querySelector("#bellBtn>svg"); if(bs){ bs.style.width=bs.style.height="21px"; }
  }

  var bar=document.createElement("nav");
  bar.className="tabbar"; bar.setAttribute("aria-label","Main");
  bar.innerHTML=
    '<a href="/"'+cur(path==="index"&&!saved)+'>'+ico('<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>')+'Home</a>'+
    '<a href="artists.html"'+cur(path==="artists")+'>'+ico('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 5a3.5 3.5 0 0 1 0 6.6M18 14.6c2.2.8 3.5 2.8 3.5 5.4"/>')+'Artists</a>'+
    '<button type="button" class="tab-shuffle" data-shuffle>'+DIAL+'Shuffle</button>'+
    '<a href="/?saved=1"'+cur(saved)+'>'+ico('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>')+'Saved</a>'+
    '<a href="profile.html" id="tabYou"'+cur(/^(profile|auth|admin|moderation|sourcing|studio|dashboard)$/.test(path))+'>'+ico('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>')+'You</a>';
  var now=bar.querySelector("[aria-current]"); if(now) now.insertAdjacentHTML("afterbegin",'<i class="tab-dot"></i>');
  bar.addEventListener("pointerdown",function(e){ var t=e.target.closest("a,button"); if(!t) return; var g=t.querySelector("svg:not(.dial)"); if(g&&g.animate) g.animate([{transform:"scale(1)"},{transform:"scale(.78)"},{transform:"scale(1.12)"},{transform:"scale(1)"}],{duration:320,easing:"ease-out"}); });
  document.body.appendChild(bar);

  window.siteToast=function(msg){
    var o=document.querySelector(".site-toast"); if(o) o.remove();
    var t=document.createElement("div"); t.className="site-toast"; t.setAttribute("role","status"); t.textContent=msg;
    document.body.appendChild(t); setTimeout(function(){ t.remove(); },2600);
  };

  // Shuffle: the dial turns while one random video is pulled, then it opens.
  var busy=false;
  document.addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("[data-shuffle]"); if(!b||busy) return;
    busy=true; var d=b.querySelector(".dial"); if(d) d.classList.add("spin");
    var ex=""; try{ var bl=JSON.parse(localStorage.getItem("vv_blocked")||"[]"); if(bl.length) ex="&excl="+encodeURIComponent(bl.join(",")); }catch(_){}
    var min=new Promise(function(r){ setTimeout(r,450); });
    Promise.all([fetch(API+"/api/videos?all=1&limit=1&sort=random"+ex+"&_="+Date.now()).then(function(r){ return r.json(); }),min])
      .then(function(a){ var v=a[0].videos&&a[0].videos[0]; if(!v) throw 0; var r=(d||b).getBoundingClientRect(); try{ sessionStorage.setItem("vv_open",(r.left+r.width/2)+","+(r.top+r.height/2)); sessionStorage.setItem("vv_hero",JSON.stringify({slug:v.slug,thumb:/uploads\/t\//.test(v.thumbUrl||"")?v.thumbUrl:"",title:v.title})); }catch(_){} (window.__inMini?window.top:window).location.href="/watch?slug="+encodeURIComponent(v.slug); })
      .catch(function(){ window.siteToast("Shuffle couldn't reach the library. Try again."); })
      .then(function(){ setTimeout(function(){ busy=false; if(d) d.classList.remove("spin"); },1500); });
  });

  // A marker that travels to the chosen tab. Call again after the choice changes.
  window.tabLine=function(box){
    if(!box) return; var on=box.querySelector(".on"),l=box.querySelector(":scope>.tl"),fresh=!l; if(!on) return;
    if(fresh){ l=document.createElement("i"); l.className="tl"; box.appendChild(l); l.style.transition="none"; }
    var cs=getComputedStyle(on),pl=parseFloat(cs.paddingLeft)||0,pr=parseFloat(cs.paddingRight)||0;
    l.style.transform="translateX("+(on.offsetLeft+pl)+"px) scaleX("+Math.max(1,on.offsetWidth-pl-pr)+")";
    if(fresh) requestAnimationFrame(function(){ l.style.transition=""; });
  };

  // Log in without leaving the page. The panel's code is fetched the first time it's needed.
  if(!window.vaultLogin) window.vaultLogin=function(o){
    var me=window.vaultLogin,c=document.createElement("script"); c.src="/login.js?v=1";
    c.onload=function(){ if(window.vaultLogin!==me) window.vaultLogin(o); }; c.onerror=function(){ location.href="/auth.html?next="+encodeURIComponent((o&&o.next)||location.pathname+location.search); };
    document.head.appendChild(c);
  };
  document.addEventListener("click",function(e){
    var a=e.target.closest&&e.target.closest('a[href*="auth.html"]'); if(!a||e.ctrlKey||e.metaKey||e.button||path==="auth") return;
    e.preventDefault(); var m=document.getElementById("acctMenu"); if(m) m.classList.remove("open");
    var u=new URL(a.href,location.href); window.vaultLogin({next:u.searchParams.get("next")?new URL(u.searchParams.get("next"),location.origin+"/").href:"",mode:u.searchParams.get("mode")==="signup"?"join":"login",why:a.dataset.why||""});
  },true);   // before menus stop the click

  // Notifications, on every page that has the header
  var bell=document.getElementById("bellBtn");
  if(bell) (function(){
    var n=document.getElementById("bellN"),panel=document.getElementById("bellPanel"),data,unread=0;
    function e(s){ return String(s||"").replace(/[&<>"]/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
    function safe(u){ u=String(u||""); return /^(https?:\/\/|\/(?!\/)|[\w-]+\.html)/i.test(u)?u:"#"; }
    fetch(API+"/api/me/notifications",{credentials:"include"}).then(function(r){ return r.ok?r.json():null; }).then(function(d){
      if(!d) return; data=d; bell.style.display="flex"; unread=Number(d.unread||0);
      if(unread){ n.textContent=unread>99?"99+":unread; n.style.display="flex"; var g=bell.querySelector("svg"); if(g&&g.animate) g.animate([0,-16,13,-9,6,0].map(function(a){ return {transform:"rotate("+a+"deg)",transformOrigin:"50% 10%"}; }),{duration:800,delay:500}); }
    }).catch(function(){});
    function toggle(ev){
      if(ev.target.closest(".bell-panel")) return; ev.stopPropagation();
      var o=!panel.classList.contains("open"); panel.classList.toggle("open",o); if(!o) return;
      var l=(data&&data.notifications)||[];
      panel.innerHTML=l.length?l.slice(0,15).map(function(x){ return '<a class="bn'+(x.read?"":" un")+'" href="'+e(safe(x.link))+'"><div class="bn-t">'+e(x.title)+'</div><div class="bn-m">'+e(x.message)+'</div></a>'; }).join("")
        :'<div class="bn-empty">Nothing yet. Follow an artist and new videos will show up here.</div>';
      if(unread){ fetch(API+"/api/me/notifications/read",{method:"POST",credentials:"include"}).catch(function(){}); unread=0; n.style.display="none"; }
    }
    bell.addEventListener("click",toggle);
    bell.addEventListener("keydown",function(ev){ if(ev.key==="Enter"||ev.key===" "){ ev.preventDefault(); toggle(ev); } if(ev.key==="Escape") panel.classList.remove("open"); });
    document.addEventListener("click",function(ev){ if(!ev.target.closest("#bellBtn")) panel.classList.remove("open"); });
  })();

  // Phone search
  var so=document.getElementById("searchOpen"), sc=document.getElementById("searchClose"), si=document.getElementById("searchInput");
  if(so){
    so.addEventListener("click",function(){ document.body.classList.add("searching"); si.focus(); });
    sc.addEventListener("click",function(){ document.body.classList.remove("searching"); si.blur(); });
    si.addEventListener("keydown",function(e){ if(e.key==="Escape") sc.click(); });
  }
  // The bar slides away while you scroll down and comes back the moment you scroll up.
  var last=scrollY, root=document.documentElement; window.__still=performance.now()+700;
  addEventListener("scroll",function(){
    var y=Math.max(0,scrollY); if(performance.now()<window.__still){ last=y; return; }   // the page is being put back where it was: keep the bar
    if(Math.abs(y-last)<8) return;
    root.classList.toggle("head-up",y>last&&y>120&&!document.body.classList.contains("searching")); last=y;
  },{passive:true});

  // Away from the homepage, the search box sends you there.
  if(path!=="index"){
    var f=document.getElementById("searchForm"), i=document.getElementById("searchInput"), x=document.getElementById("searchX");
    if(f){
      f.addEventListener("submit",function(e){ if(!i.value.trim()) e.preventDefault(); });
      i.addEventListener("input",function(){ x.classList.toggle("vis",!!i.value); });
      x.addEventListener("click",function(){ i.value=""; x.classList.remove("vis"); i.focus(); });
    }
  }

  window.siteBack=function(){ var from=false; try{ from=sessionStorage.getItem("vv_in")==="1"; }catch(e){} if(from&&history.length>1) history.back(); else location.href="/"; };
  try{ if(path!=="watch"){ sessionStorage.setItem("vv_in","1"); if(path==="index"||path==="artists") sessionStorage.setItem("vv_last",location.pathname+location.search); } }catch(e){}

  // A page animation the browser gives up on (screen turned, tab hidden) is not an error.
  addEventListener("pagereveal",function(e){ var t=e.viewTransition; if(t){ t.ready.catch(function(){}); t.finished.catch(function(){}); } });

  // Opening a video: the thumbnail you pressed grows into the player, and its title is there at once.
  document.addEventListener("click",function(e){
    var a=e.target.closest&&e.target.closest('a[href*="/watch?slug="]'); if(!a||e.ctrlKey||e.metaKey||e.button) return;
    var box=a.closest(".card,.r-row")||a,img=box.querySelector(".c-img"),t=box.querySelector(".c-title");
    try{ if(path==="index") sessionStorage.setItem("vv_y",scrollY); sessionStorage.setItem("vv_hero",JSON.stringify({slug:new URL(a.href,location.href).searchParams.get("slug"),thumb:img?img.currentSrc||img.src:"",title:t?t.textContent:""})); }catch(_){}
    var c=box.querySelector(".c-cover"); if(c&&img){ var old=document.querySelector(".player-shell"); if(old) old.style.viewTransitionName="none"; c.style.viewTransitionName="hero"; }
  },true);

  // On phones the You tab opens the account menu (profile, saved, upload, admin, log out).
  var you=document.getElementById("tabYou");
  you.addEventListener("click",function(e){
    var m=document.getElementById("acctMenu"); if(!m||!m.children.length) return;
    e.preventDefault(); e.stopPropagation(); m.classList.toggle("open"); try{ if(window.__inMini&&m.classList.contains("open")) window.top.__miniUp(); }catch(_){}
  });

  if(window.__PREVIEW__){
    var looks=[["","Black and gold","#0b0c10","#ecba58"],["plum","Plum","#21162a","#ecba58"],["midnight","Midnight blue","#0f1a2b","#ecba58"],["cherry","Cherry","#1a0d11","#ff6480"]];
    var d=document.createElement("details"); d.className="test-panel";
    d.innerHTML='<summary>Test site</summary><button type="button" class="tp-s">'+(window.__sample?"Leave the sample account":"See profile and admin (no login)")+'</button>'+looks.map(function(l){ return '<button type="button" data-look="'+l[0]+'"><i style="background:linear-gradient(90deg,'+l[2]+' 50%,'+l[3]+' 50%)"></i>'+l[1]+'</button>'; }).join("")+
      '<a href="https://34vaultvideo.com/'+location.pathname.replace(/^\//,"")+location.search+'">Same page on the live site</a>';
    var mark=function(){ var c=document.documentElement.getAttribute("data-look")||""; d.querySelectorAll("[data-look]").forEach(function(b){ b.setAttribute("aria-pressed",String(b.dataset.look===c)); }); };
    d.addEventListener("click",function(e){ var b=e.target.closest("button"); if(!b) return; if(b.className==="tp-s"){ window.__sample?window.__sampleStop():window.__sampleStart(); return; } var l=b.dataset.look;
      if(l) document.documentElement.setAttribute("data-look",l); else document.documentElement.removeAttribute("data-look");
      try{ localStorage.setItem("vv_look",l); }catch(_){} mark(); });
    mark(); document.body.appendChild(d);
  }
})();
