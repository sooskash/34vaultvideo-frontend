/* 34Vault video player. Works with ads.js: the first play goes through opts.preroll(),
   and nothing here touches the film while video.__adRunning is true. */
window.VaultPlayer=function(vid,shell,opts){
  opts=opts||{};
  function I(p,f){ return '<svg viewBox="0 0 24 24" fill="'+(f?"currentColor":"none")+'" stroke="'+(f?"none":"currentColor")+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>'; }
  var PLAY=I('<path d="M7 4.2c0-1 1.1-1.6 2-1.1l11.5 7.8c.7.5.7 1.7 0 2.2L9 20.9c-.9.5-2-.1-2-1.1z"/>',1),
      PAUSE=I('<rect x="5.5" y="3.5" width="4.6" height="17" rx="1.2"/><rect x="13.9" y="3.5" width="4.6" height="17" rx="1.2"/>',1),
      AGAIN=I('<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/>'),
      BACK=I('<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/><text x="12" y="15.2" font-size="7.5" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">10</text>'),
      FWD=I('<path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v4.5h-4.5"/><text x="12" y="15.2" font-size="7.5" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">10</text>'),
      VOL=I('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'),
      MUTE=I('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>'),
      NEXT=I('<path d="M5 4.5v15l10.5-7.5z" fill="currentColor"/><path d="M19 5v14"/>'),
      GEAR=I('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'),
      PIP=I('<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11.5" width="6.5" height="5" rx="1" fill="currentColor" stroke="none"/>'),
      WIDE=I('<rect x="2.5" y="6.5" width="19" height="11" rx="1.5"/><path d="m8.5 10-2 2 2 2M15.5 10l2 2-2 2"/>'),
      FULL=I('<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>'),
      SMALL=I('<path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5"/>');
  function ls(k,v){ try{ if(v===undefined) return localStorage.getItem(k); localStorage.setItem(k,v); }catch(e){} return null; }
  function T(s){ s=Math.max(0,Math.floor(s||0)); var h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=String(s%60).padStart(2,"0"); return h?h+":"+String(m).padStart(2,"0")+":"+x:m+":"+x; }

  var ui=document.createElement("div"); ui.style.display="contents";
  ui.innerHTML='<div class="p-tap"></div><button type="button" class="p-back" aria-label="Back">'+I('<path d="m14.5 5-7 7 7 7"/>')+'</button>'+
    '<div class="p-hint l"></div><div class="p-hint r"></div>'+
    '<div class="p-wait">'+(window.__DIAL||"").replace('class="dial"','class="dial spin"')+'</div>'+
    '<div class="p-mid"><button type="button" class="p-jump" data-j="-10" aria-label="Back 10 seconds">'+BACK+'</button><button type="button" class="p-go" aria-label="Play">'+PLAY+'</button><button type="button" class="p-jump" data-j="10" aria-label="Forward 10 seconds">'+FWD+'</button></div>'+
    '<div class="p-controls"><div class="p-seek" role="slider" tabindex="0" aria-label="Position" aria-valuemin="0"><div class="p-rail"><div class="p-buf"></div><div class="p-fill"></div></div><div class="p-knob"></div><div class="p-tip"><canvas width="192" height="108" hidden></canvas><span>0:00</span></div></div>'+
    '<div class="p-bar"><button type="button" class="p-play" aria-label="Play">'+PLAY+'</button>'+
      '<button type="button" class="p-next" aria-label="Next video">'+NEXT+'</button>'+
      '<div class="p-vol"><button type="button" class="p-mute" aria-label="Mute">'+VOL+'</button><input type="range" min="0" max="1" step="0.05" aria-label="Volume"></div>'+
      '<span class="p-time">0:00 / 0:00</span><span class="p-sp"></span>'+
      '<button type="button" class="p-set" aria-label="Speed and playback" aria-expanded="false">'+GEAR+'</button>'+
      '<button type="button" class="p-pip" aria-label="Pop out and keep browsing" title="Pop out and keep browsing">'+PIP+'</button>'+
      '<button type="button" class="p-wide" aria-label="Wide view">'+WIDE+'</button>'+
      '<button type="button" class="p-fs" aria-label="Full screen">'+FULL+'</button></div></div>'+
    '<div class="p-menu"><div class="p-qual" hidden><h4>Quality</h4><div class="p-qs"></div></div><h4>Speed</h4><div class="p-speeds">'+[0.5,0.75,1,1.25,1.5,2].map(function(s){ return '<button type="button" data-s="'+s+'">'+s+'×</button>'; }).join("")+'</div>'+
      '<label class="p-sw">Play next video<input type="checkbox" class="p-auto"></label><label class="p-sw">Loop this video<input type="checkbox" class="p-loop"></label><button type="button" class="p-sw p-float">Float over other apps</button>'+
      '<div class="p-keys"><h4>Keyboard</h4><p><b>Space</b> play or pause</p><p><b>← →</b> skip 5 seconds</p><p><b>J L</b> skip 10 seconds</p><p><b>0–9</b> jump to a point</p><p><b>↑ ↓</b> volume</p><p><b>F T I</b> full screen, wide, pop out</p><p><b>M N</b> mute, next video</p></div></div>'+
    '<div class="p-fast">2× speed</div><div class="p-flash"></div>';
  shell.appendChild(ui);
  function q(s){ return ui.querySelector(s); }
  var tap=q(".p-tap"),go=q(".p-go"),play=q(".p-play"),seek=q(".p-seek"),fill=q(".p-fill"),buf=q(".p-buf"),knob=q(".p-knob"),tip=q(".p-tip"),time=q(".p-time"),
      mute=q(".p-mute"),vol=q(".p-vol input"),menu=q(".p-menu"),setB=q(".p-set"),fsB=q(".p-fs"),pip=q(".p-pip"),hint={l:q(".p-hint.l"),r:q(".p-hint.r")};
  var flash=q(".p-flash");
  var begun=false,starting=false,drag=false,hideT=0,waitT=0,touch=false;
  function dur(){ return isFinite(vid.duration)?vid.duration:0; }

  // ── playing ──
  function sync(){
    var idle=vid.paused||vid.ended, ic=vid.ended?AGAIN:idle?PLAY:PAUSE, lb=vid.ended?"Play again":idle?"Play":"Pause";
    play.innerHTML=go.innerHTML=ic; play.setAttribute("aria-label",lb); go.setAttribute("aria-label",lb);
    shell.classList.toggle("done",vid.ended);
    if(idle) show();
  }
  function start(){          // very first play: give the pre-roll its chance
    if(begun||starting) return; starting=true;
    var done=function(ad){ starting=false; begun=true; shell.classList.add("begun"); 
      // Autoplay refused: go back to "not started", so one tap anywhere on the picture starts it (and its ad).
      if(!ad) vid.play().catch(function(e){ if(e&&e.name==="NotAllowedError"){ begun=false; shell.classList.remove("begun"); } sync(); }); show(); };
    (opts.preroll?opts.preroll():Promise.resolve(false)).then(done,function(){ done(false); });
  }
  function toggle(){
    if(vid.__adRunning) return;
    if(!begun) return start();
    var go_=vid.paused||vid.ended; if(go_) vid.play().catch(function(){}); else vid.pause();
    flash.innerHTML=go_?PLAY:PAUSE; if(flash.animate) flash.animate([{opacity:.95,transform:"scale(.7)"},{opacity:0,transform:"scale(1.5)"}],{duration:420,easing:"ease-out"});
  }
  function jump(d){ if(vid.__adRunning||!dur()) return; vid.currentTime=Math.max(0,Math.min(dur()-.1,vid.currentTime+d)); paint(); }

  // ── showing and hiding controls ──
  function show(){ shell.classList.add("ui"); clearTimeout(hideT); hideT=setTimeout(hide,2600); }
  function hide(){ if(vid.paused||vid.ended||drag||menu.classList.contains("open")) return; shell.classList.remove("ui"); }
  shell.addEventListener("pointermove",function(e){ if(e.pointerType==="mouse") show(); });
  shell.addEventListener("pointerleave",function(e){ if(e.pointerType==="mouse"){ clearTimeout(hideT); hide(); } });
  ui.addEventListener("focusin",show);
  shell.addEventListener("pointerdown",function(e){ touch=e.pointerType!=="mouse"; },true);

  // Tap: mouse plays/pauses; a finger shows the controls; two quick taps on a side skip 10s.
  var lastT=0,lastSide="",run=0,hintT=0;
  // Press and hold anywhere for 2× until you let go.
  var holdT=0,held=false,sx=0,sy=0,base=1;
  function release(){ clearTimeout(holdT); if(held){ vid.playbackRate=base; shell.classList.remove("fast"); setTimeout(function(){ held=false; },60); } }
  tap.addEventListener("pointerdown",function(e){
    if(e.button||!begun||vid.paused||vid.__adRunning) return; sx=e.clientX; sy=e.clientY;
    clearTimeout(holdT); holdT=setTimeout(function(){ held=true; base=vid.playbackRate; vid.playbackRate=2; shell.classList.add("fast"); hide(); },420);
  });
  tap.addEventListener("pointermove",function(e){ if(!held&&Math.abs(e.clientX-sx)+Math.abs(e.clientY-sy)>12) clearTimeout(holdT); });
  ["pointerup","pointercancel","pointerleave"].forEach(function(n){ tap.addEventListener(n,release); });
  tap.addEventListener("contextmenu",function(e){ if(touch) e.preventDefault(); });

  tap.addEventListener("click",function(e){
    if(held) return;
    var mn=opts.mini&&opts.mini(); if(mn&&mn.dragged) return;
    if(mn&&mn.isOn()){ mn.expand(); return; }
    if(menu.classList.contains("open")){ closeMenu(); return; }
    if(!begun||!touch) return toggle();
    var r=shell.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,side=x<.38?"l":x>.62?"r":"",now=Date.now();
    if(side&&side===lastSide&&now-lastT<(run?700:320)){
      run++; jump(side==="l"?-10:10);
      hint[side].textContent=(side==="l"?"−":"+")+run*10+"s"; hint[side].classList.add("show");
      clearTimeout(hintT); hintT=setTimeout(function(){ hint.l.classList.remove("show"); hint.r.classList.remove("show"); },600);
      if(!vid.paused) shell.classList.remove("ui");
    } else { run=0; shell.classList.contains("ui")&&!vid.paused?shell.classList.remove("ui"):show(); }
    lastT=now; lastSide=side;
  });
  tap.addEventListener("dblclick",function(){ if(!touch&&begun) full(); });
  function clean(fn){ return function(){ var mn=opts.mini&&opts.mini(); if(!(mn&&mn.dragged)) fn(); }; }   // a drag that began on a button is not a press
  go.addEventListener("click",clean(toggle)); play.addEventListener("click",toggle);
  ui.querySelectorAll(".p-jump").forEach(function(b){ b.addEventListener("click",clean(function(){ jump(+b.dataset.j); show(); })); });
  q(".p-back").addEventListener("click",function(){ if(opts.back) opts.back(); });
  q(".p-next").addEventListener("click",function(){ if(!vid.__adRunning&&opts.next) opts.next(); });

  // ── seek bar ──
  function place(p){ fill.style.transform="scaleX("+p+")"; knob.style.left=p*100+"%"; }
  function paint(){
    if(drag) return; var d=dur(); place(d?vid.currentTime/d:0);
    time.textContent=T(vid.currentTime)+" / "+T(d||opts.duration);
    seek.setAttribute("aria-valuemax",Math.round(d)); seek.setAttribute("aria-valuenow",Math.round(vid.currentTime)); seek.setAttribute("aria-valuetext",T(vid.currentTime));
  }
  function at(e){ var r=seek.getBoundingClientRect(); return Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)); }
  var cv=tip.querySelector("canvas"),tipT=tip.querySelector("span"),pv=null,want=-1,busy=false,ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1),pvDead=ios;
  function tipAt(p){ var w=seek.clientWidth,h=cv.hidden?26:100; tip.style.left=Math.max(h,Math.min(w-h,p*w))+"px"; tipT.textContent=T(p*dur()); peek(p*dur()); }
  // Preview picture: a second, silent copy of the video that only ever seeks.
  function peek(t){
    // While moving: the small ready-made picture. Once you pause on a spot: the exact frame.
    var quick=tl&&tl.count&&dur(); if(quick) small(t);
    clearTimeout(restT); if(pvDead||!begun||!dur()) return;
    if(quick) restT=setTimeout(function(){ exact(t); },220); else exact(t);
  }
  var restT=0;
  function exact(t){
    want=t;
    if(!pv){
      if(navigator.connection&&navigator.connection.saveData){ pvDead=true; return; }
      pv=document.createElement("video"); pv.muted=true; pv.playsInline=true; pv.preload="metadata"; pv.src=vid.currentSrc||vid.src;
      pv.addEventListener("error",function(){ pvDead=true; cv.hidden=true; });
      pv.addEventListener("loadedmetadata",function(){ var r=pv.videoWidth/pv.videoHeight; if(r<1){ cv.height=168; cv.width=Math.round(168*r); } else { cv.width=192; cv.height=Math.round(192/r); } step(); });
      pv.addEventListener("seeked",function(){ busy=false; try{ cv.getContext("2d").drawImage(pv,0,0,cv.width,cv.height); cv.hidden=false; }catch(e){ pvDead=true; } step(); });
    }
    step();
  }
  var smalls={},smallN=0;
  function small(t){
    var n=Math.min(tl.count,Math.max(1,Math.floor(t/tl.every)+1)); if(n===smallN) return; smallN=n;
    var im=smalls[n]; if(!im){ im=smalls[n]=new Image(); im.referrerPolicy="no-referrer"; im.src=/\{time\}/.test(tl.url)?tl.url.replace("{time}",n):tl.url+"/"+n+".jpg"; }
    var draw=function(){ if(smallN!==n||!im.naturalWidth) return; cv.width=im.naturalWidth; cv.height=im.naturalHeight; cv.getContext("2d").drawImage(im,0,0); cv.hidden=false; };
    if(im.complete) draw(); else im.onload=draw;
  }
  function step(){ if(busy||want<0||!pv||pv.readyState<1) return; var t=want; want=-1; if(Math.abs(pv.currentTime-t)<.4&&!cv.hidden) return; busy=true; pv.currentTime=t; }
  vid.addEventListener("loadstart",function(){ if(pv){ pv.removeAttribute("src"); pv=null; busy=false; cv.hidden=true; } pvDead=ios; });
  seek.addEventListener("pointerdown",function(e){ if(!dur()) return; e.preventDefault(); drag=true; seek.classList.add("drag"); try{ seek.setPointerCapture(e.pointerId); }catch(_){} var p=at(e); place(p); tipAt(p); });
  seek.addEventListener("pointermove",function(e){ var p=at(e); tipAt(p); if(drag){ place(p); time.textContent=T(p*dur())+" / "+T(dur()); } });
  function drop(e){ if(!drag) return; drag=false; seek.classList.remove("drag"); if(e.type==="pointerup") vid.currentTime=at(e)*dur(); show(); }
  seek.addEventListener("pointerup",drop); seek.addEventListener("pointercancel",drop);

  // ── sound, speed, loop, autoplay ──
  function volUI(){ var off=vid.muted||vid.volume===0; mute.innerHTML=off?MUTE:VOL; mute.setAttribute("aria-label",off?"Unmute":"Mute"); vol.value=off?0:vid.volume; }
  var sv=parseFloat(ls("vv_vol")); if(sv>0&&sv<=1) vid.volume=sv;
  mute.addEventListener("click",function(){ vid.muted=!vid.muted; if(!vid.muted&&vid.volume===0) vid.volume=.6; });
  vol.addEventListener("input",function(){ vid.volume=+vol.value; vid.muted=vid.volume===0; if(vid.volume) ls("vv_vol",String(vid.volume)); });
  vid.addEventListener("volumechange",volUI);
  var sb=[].slice.call(ui.querySelectorAll("[data-s]")).concat(opts.speeds?[].slice.call(opts.speeds.querySelectorAll("[data-s]")):[]);
  function speed(s){ vid.defaultPlaybackRate=vid.playbackRate=s; sb.forEach(function(b){ b.classList.toggle("on",+b.dataset.s===s); }); }
  sb.forEach(function(b){ b.addEventListener("click",function(){ speed(+b.dataset.s); ls("vv_speed",b.dataset.s); closeMenu(); }); });
  speed(+ls("vv_speed")||1);   // default speed also set in Settings
  var auto=q(".p-auto"),loop=q(".p-loop");
  var autos=[auto].concat(opts.auto||[]);
  autos.forEach(function(a){ a.checked=ls("vv_autonext")!=="0"; a.addEventListener("change",function(){ ls("vv_autonext",a.checked?"1":"0"); autos.forEach(function(x){ x.checked=a.checked; }); }); });
  loop.addEventListener("change",function(){ vid.loop=loop.checked; });
  function closeMenu(){ menu.classList.remove("open"); setB.setAttribute("aria-expanded","false"); show(); }
  setB.addEventListener("click",function(){ var o=menu.classList.toggle("open"); setB.setAttribute("aria-expanded",String(o)); show(); });
  document.addEventListener("click",function(e){ if(menu.classList.contains("open")&&!shell.contains(e.target)) closeMenu(); });

  // ── quality ── "Auto" matches the screen and the connection; a pick is remembered.
  var quals=[],tl=null,wantQ=+ls("vv_q")||0,nowQ=0;
  function autoQ(){
    var c=navigator.connection||{},px=Math.min(screen.width,screen.height)*(window.devicePixelRatio||1),top=px>=760&&screen.width>=900?1080:720;
    if(c.saveData||/2g|3g/.test(c.effectiveType||"")) top=480; else if(c.downlink&&c.downlink<4) top=Math.min(top,720);
    return top;
  }
  function fits(w){ var a=quals.filter(function(h){ return h<=w; }); return a.length?a[a.length-1]:quals[0]; }
  function qUI(){
    q(".p-qual").hidden=quals.length<2;
    q(".p-qs").innerHTML=[0].concat(quals.slice().reverse()).map(function(h){ return '<button type="button" data-q="'+h+'" class="'+(h===wantQ?"on":"")+'">'+(h?(h>=2160?"4K":h+"p"):"Auto")+(h||wantQ?"":" <small>"+(nowQ>=2160?"4K":nowQ+"p")+"</small>")+'</button>'; }).join("");
    q(".p-qs").querySelectorAll("button").forEach(function(b){ b.addEventListener("click",function(){ wantQ=+b.dataset.q; ls("vv_q",String(wantQ)); useQ(fits(wantQ||autoQ())); closeMenu(); }); });
  }
  function useQ(h){
    if(h===nowQ){ qUI(); return; } nowQ=h; qUI();
    var t=vid.currentTime,on=!vid.paused&&!vid.ended,rate=vid.playbackRate; wait(true); vid.src=opts.srcFor(h); vid.load();
    vid.addEventListener("loadedmetadata",function(){ if(t) vid.currentTime=t; vid.playbackRate=rate; if(on) vid.play().catch(function(){}); },{once:true});
  }
  function setQualities(list,timeline){ quals=(list||[]).slice().sort(function(a,b){ return a-b; }); tl=timeline||null; if(quals.length) nowQ=fits(wantQ||autoQ()); qUI(); }

  // ── full screen and pop-out ──
  function isFull(){ return document.fullscreenElement||document.webkitFullscreenElement; }
  function full(){
    if(vid.__adRunning) return;
    if(isFull()){ (document.exitFullscreen||document.webkitExitFullscreen).call(document); return; }
    var f=shell.requestFullscreen||shell.webkitRequestFullscreen;
    if(!f){ if(vid.webkitEnterFullscreen) vid.webkitEnterFullscreen(); return; }   // iPhone
    Promise.resolve(f.call(shell)).then(function(){ if(vid.videoWidth>vid.videoHeight&&screen.orientation&&screen.orientation.lock) return screen.orientation.lock("landscape"); }).catch(function(){});
  }
  fsB.addEventListener("click",full);
  ["fullscreenchange","webkitfullscreenchange"].forEach(function(n){ document.addEventListener(n,function(){ fsB.innerHTML=isFull()?SMALL:FULL; fsB.setAttribute("aria-label",isFull()?"Leave full screen":"Full screen"); }); });
  pip.addEventListener("click",function(){ if(opts.popOut) opts.popOut(); });
  var flo=q(".p-float"); if(!document.pictureInPictureEnabled) flo.style.display="none";
  flo.addEventListener("click",function(){ closeMenu(); if(vid.__adRunning) return; (document.pictureInPictureElement?document.exitPictureInPicture():vid.requestPictureInPicture()).catch(function(){}); });

  function wide(on){ document.body.classList.toggle("wide",on); q(".p-wide").setAttribute("aria-pressed",String(on)); ls("vv_wide",on?"1":"0"); }
  wide(ls("vv_wide")==="1");
  q(".p-wide").addEventListener("click",function(){ wide(!document.body.classList.contains("wide")); });

  // ── loading sign: only once a stall is long enough to notice ──
  function wait(on){ clearTimeout(waitT); if(on) waitT=setTimeout(function(){ if(!vid.paused&&!vid.__adRunning) shell.classList.add("wait"); },280); else shell.classList.remove("wait"); }
  ["waiting","seeking"].forEach(function(n){ vid.addEventListener(n,function(){ wait(true); }); });
  ["playing","seeked","pause","error","ended","canplay"].forEach(function(n){ vid.addEventListener(n,function(){ wait(false); }); });
  vid.addEventListener("play",function(){ if(vid.readyState<3) wait(true); });

  // ── pick up where you left off ──
  var KEY="vv_pos",asked=false,lastSave=0;
  function pos(){ try{ return JSON.parse(ls(KEY)||"{}"); }catch(e){ return {}; } }
  function keep(t){ var o=pos(); if(t) o[opts.id]=[Math.floor(t),Date.now()]; else delete o[opts.id]; var k=Object.keys(o); if(k.length>60) k.sort(function(a,b){ return o[a][1]-o[b][1]; }).slice(0,k.length-60).forEach(function(x){ delete o[x]; }); ls(KEY,JSON.stringify(o)); }
  vid.addEventListener("loadedmetadata",function(){
    shell.classList.toggle("tall",vid.videoHeight>vid.videoWidth*1.1); paint();
    if(asked||!opts.id) return; asked=true; var p=pos()[opts.id];
    if(!p||p[0]<20||p[0]>dur()*.9) return;
    vid.currentTime=p[0];
    var n=document.createElement("div"); n.className="p-note"; n.innerHTML='Resuming at '+T(p[0])+'<button type="button">Start over</button>';
    n.querySelector("button").addEventListener("click",function(){ vid.currentTime=0; n.remove(); }); shell.appendChild(n);
    vid.addEventListener("playing",function(){ setTimeout(function(){ n.remove(); },5000); },{once:true});
  });
  vid.addEventListener("timeupdate",function(){ paint(); if(opts.id&&begun&&Date.now()-lastSave>4000&&!vid.paused){ lastSave=Date.now(); if(vid.currentTime>20) keep(vid.currentTime); } });
  vid.addEventListener("ended",function(){ keep(0); });
  vid.addEventListener("progress",function(){ var d=dur(),b=vid.buffered; if(d&&b.length) buf.style.transform="scaleX("+b.end(b.length-1)/d+")"; });
  ["play","pause","ended"].forEach(function(n){ vid.addEventListener(n,sync); });
  vid.addEventListener("playing",function(){ if(!vid.__adRunning){ begun=true; shell.classList.add("begun"); } });

  // ── keyboard ──
  document.addEventListener("keydown",function(e){
    var t=e.target,tag=t.tagName;
    if(e.ctrlKey||e.metaKey||e.altKey||/^(TEXTAREA|SELECT)$/.test(tag)||(tag==="INPUT"&&t.type!=="checkbox"&&t.type!=="range")) return;
    if(vid.__adRunning){ if(/^( |k|n|f|ArrowLeft|ArrowRight)$/.test(e.key)) e.preventDefault(); return; }
    if(e.key===" "&&/^(BUTTON|A|INPUT)$/.test(tag)) return;
    if(tag==="INPUT"&&/^Arrow/.test(e.key)) return;
    switch(e.key){
      case " ": case "k": e.preventDefault(); toggle(); break;
      case "ArrowLeft": e.preventDefault(); jump(-5); show(); break;
      case "ArrowRight": e.preventDefault(); jump(5); show(); break;
      case "j": jump(-10); show(); break;
      case "l": jump(10); show(); break;
      case "ArrowUp": case "ArrowDown":
        if(!shell.contains(document.activeElement)&&!shell.matches(":hover")&&!isFull()) return;
        e.preventDefault(); vid.muted=false; vid.volume=Math.max(0,Math.min(1,Math.round((vid.volume+(e.key==="ArrowUp"?.1:-.1))*10)/10)); ls("vv_vol",String(vid.volume||.1)); show(); break;
      case "t": q(".p-wide").click(); break;
      case "f": full(); break;
      case "i": if(opts.popOut) opts.popOut(); break;
      case "m": mute.click(); show(); break;
      case "n": if(opts.next) opts.next(); break;
      case "Escape": closeMenu(); break;
      default: if(/^[0-9]$/.test(e.key)&&dur()){ vid.currentTime=dur()*e.key/10; show(); }
    }
  });

  volUI(); sync(); paint();
  return {start:start,toggle:toggle,full:full,setQualities:setQualities,startQuality:function(){ return wantQ||autoQ(); }};
};
