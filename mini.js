/* Pop-out player: the video shrinks into a corner and keeps playing while the rest of the
   site opens behind it. The site runs in a full-size frame under the video, so nothing about
   the other pages changes; config.js makes video links inside that frame open normally. */
window.VaultMini=function(vid,shell,o){
  var root=document.documentElement,on=false,frame=null,scroll=0,watchUrl=location.href,watchTitle=document.title,corner="br",depth=-1;
  var stick=shell.closest(".w-stick")||shell.parentElement,docked=false,pull=null;
  var I=function(p){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>'; };
  var ctl=document.createElement("div"); ctl.className="m-ctl";
  ctl.innerHTML='<button type="button" class="m-big" aria-label="Back to the video page">'+I('<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>')+'</button>'+
    '<button type="button" class="m-play" aria-label="Pause"></button><button type="button" class="m-x" aria-label="Close video">'+I('<path d="M6 6l12 12M18 6 6 18"/>')+'</button><div class="m-line"><i></i></div>';
  shell.appendChild(ctl);
  var play=ctl.querySelector(".m-play"),line=ctl.querySelector("i");
  function icon(){ var p=vid.paused||vid.ended; play.innerHTML=p?'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.2c0-1 1.1-1.6 2-1.1l11.5 7.8c.7.5.7 1.7 0 2.2L9 20.9c-.9.5-2-.1-2-1.1z"/></svg>':'<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5.5" y="3.5" width="4.6" height="17" rx="1.2"/><rect x="13.9" y="3.5" width="4.6" height="17" rx="1.2"/></svg>'; play.setAttribute("aria-label",p?"Play":"Pause"); }
  ["play","pause","ended"].forEach(function(n){ vid.addEventListener(n,icon); }); icon();
  vid.addEventListener("timeupdate",function(){ if((on||docked)&&vid.duration) line.style.width=vid.currentTime/vid.duration*100+"%"; });

  // Move between two places smoothly: measure before, change, then play the difference.
  function glide(change,ms){
    var a=shell.getBoundingClientRect(); change(); var b=shell.getBoundingClientRect();
    if(!shell.animate||!b.width||matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    shell.animate([{transformOrigin:"0 0",transform:"translate("+(a.left-b.left)+"px,"+(a.top-b.top)+"px) scale("+a.width/b.width+")"},{transformOrigin:"0 0",transform:"none"}],{duration:ms||340,easing:"cubic-bezier(.2,.85,.25,1)"});
  }
  function sheet(path,keep){      // the page that opens underneath
    if(keep) try{ sessionStorage.setItem("vv_restore","1"); }catch(e){}
    var f=document.createElement("iframe"); f.className="mini-browse"; f.title="Browse videos"; f.src=path||"/"; f.addEventListener("load",follow); return f;
  }
  function open(path,keep){
    if(on) return false;
    if(vid.__adRunning){ if(window.siteToast) siteToast("You can pop the video out once the ad ends"); return false; }
    enter(path||"/",keep,true); return true;
  }
  // While a video plays, the list is opened quietly underneath so that popping out has nothing left to load.
  // It asks for no ads until it is really shown (window.__peek), and is skipped on data-saver and slow connections.
  var warmPath="",warmT=0;
  function warmSoon(ms){ clearTimeout(warmT); warmT=setTimeout(function(){ (window.requestIdleCallback||setTimeout)(warm,{timeout:1500}); },ms); }
  function warm(){
    var c=navigator.connection||{}; if(on||pull||frame||vid.paused||vid.__adRunning||c.saveData||/2g|3g/.test(c.effectiveType||"")) return;
    hide(sheet(o.list(),true));
  }
  function hide(f){ window.__peek=true; warmPath=f.getAttribute("src"); frame=f; f.classList.add("warm"); f.inert=true; f.setAttribute("aria-hidden","true"); if(!f.parentNode) document.body.appendChild(f); }
  function reveal(){ window.__peek=false; frame.classList.remove("warm"); frame.inert=false; frame.removeAttribute("aria-hidden"); frame.style.opacity=""; try{ var go=frame.contentWindow.__go; if(go) go(); }catch(e){} }
  vid.addEventListener("playing",function(){ if(!frame) warmSoon(2200); });
  function enter(path,keep,move){
    on=true; depth=-1; scroll=scrollY; clearTimeout(warmT);
    if(frame&&warmPath!==path){ frame.remove(); frame=null; }      // going somewhere else than the list we had ready
    var had=frame; if(!frame){ window.__peek=false; frame=sheet(path,keep); }
    if(document.fullscreenElement) document.exitFullscreen().catch(function(){});
    history.pushState({mini:1},"",path);
    var go=function(){ undockNow(); if(had) reveal(); else document.body.appendChild(frame); root.classList.add("mini"); shell.classList.remove("ui"); };
    if(move) glide(go); else go();
    if(had) follow();
  }
  function follow(){           // keep the address bar and title in step with the page behind
    if(!on) return;
    try{ var w=frame.contentWindow,l=w.location; if(l.origin!==location.origin||frame.contentDocument.readyState==="loading"||l.href==="about:blank") return;
      // number each page opened back there, so expanding can step over them all at once
      var st=w.history.state; if(st&&st.vvd!=null) depth=st.vvd; else { depth++; w.history.replaceState(Object.assign({},st,{vvd:depth}),""); }
      history.replaceState({mini:1},"",l.pathname+l.search+l.hash); document.title=frame.contentDocument.title; }catch(e){}
  }
  function leave(){ on=false; warmSoon(4000); if(frame){ frame.remove(); frame=null; } root.classList.remove("mini"); shell.style.transform=""; document.title=watchTitle; scrollTo(0,scroll); }
  function expand(){           // step back to this page's own place in the history; popstate does the rest
    if(docked) return scrollTo({top:0,behavior:"smooth"});
    if(!on) return; if(depth<0){ history.back(); } else history.go(-(depth+1));
    setTimeout(function(){ if(on){ glide(leave); history.replaceState(null,"",watchUrl); } },450);
  }
  function close(){            // stop the video and carry on browsing, now without the frame
    if(docked){ vid.pause(); dockOff=true; glide(undockNow); return; }
    if(!on) return; var to="/"; try{ to=frame.contentWindow.location.href; sessionStorage.setItem("vv_restore","1"); }catch(e){}
    vid.pause(); shell.style.transition="opacity .15s,transform .15s"; shell.style.opacity="0"; shell.style.transform="scale(.9)";
    setTimeout(function(){ location.replace(to); },140);
  }
  addEventListener("popstate",function(e){ var m=e.state&&e.state.mini;
    if(on&&!m) glide(leave); else if(!on&&m) location.reload(); });   // Forward again: that page, in full
  ctl.querySelector(".m-big").addEventListener("click",expand);
  ctl.querySelector(".m-x").addEventListener("click",close);
  play.addEventListener("click",function(){ o.toggle(); });

  // Drag it to any corner.
  var d=null;
  shell.addEventListener("pointerdown",function(e){ if(!(on||docked)||e.target.closest("button")) return; d={x:e.clientX,y:e.clientY,m:false,id:e.pointerId}; });
  addEventListener("pointermove",function(e){ if(!d) return; var x=e.clientX-d.x,y=e.clientY-d.y; if(!d.m&&Math.abs(x)+Math.abs(y)<8) return;
    if(!d.m){ d.m=true; try{ shell.setPointerCapture(d.id); }catch(_){} } shell.style.transform="translate("+x+"px,"+y+"px)"; });
  function drop(){ if(!d) return; var moved=d.m; d=null; if(!moved) return;
    var r=shell.getBoundingClientRect(),mx=r.left+r.width/2; api.dragged=true; setTimeout(function(){ api.dragged=false; },80);
    if(r.top+r.height*.55>innerHeight||mx<0||mx>innerWidth) return close();      // flicked off the edge: done watching
    corner=(r.top+r.height/2<innerHeight/2?"t":"b")+(r.left+r.width/2<innerWidth/2?"l":"r");
    glide(function(){ shell.style.transform=""; root.setAttribute("data-corner",corner); },260); }
  addEventListener("pointerup",drop); addEventListener("pointercancel",drop);

  // Leaving for another page of the site while a video plays: take it along.
  function carry(){ try{ if(localStorage.getItem("vv_keep")==="0") return false; }catch(e){} return !vid.paused&&!vid.ended&&!vid.__adRunning&&!on&&!pull; }
  document.addEventListener("click",function(e){
    if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey) return;
    var a=e.target.closest&&e.target.closest("a[href]"); if(!a||a.target||a.hasAttribute("download")||!carry()) return;
    var u=new URL(a.href,location.href); if(u.origin!==location.origin||/^\/(watch|auth|vid|mp4|v)\b/.test(u.pathname)) return;
    e.preventDefault(); open(u.pathname+u.search+u.hash);
  });
  var f=document.getElementById("searchForm");
  if(f) f.addEventListener("submit",function(e){ var t=f.q.value.trim(); if(e.defaultPrevented||!t||!carry()) return; e.preventDefault(); open("/?q="+encodeURIComponent(t)); });

  // ── Pull the video down to pop it out, push it up for full screen (touch) ──
  var fade=[],due=0;
  function setP(p){ pull.p=p; if(due) return; due=requestAnimationFrame(function(){ due=0; if(pull) paint(pull.p); }); }
  function paint(p){ var k=Math.pow(p,1.15),r=pull.r,t=pull.t;
    shell.style.transform="translate3d("+(t.x-r.left)*k+"px,"+(t.y-r.top)*p+"px,0) scale("+(1+(t.w/r.width-1)*k)+")";
    var gone=Math.max(0,1-p*2.2); fade.forEach(function(e){ e.style.opacity=gone; }); frame.style.opacity=Math.min(1,p*1.7); }
  function startPull(){
    var r=shell.getBoundingClientRect(),tall=shell.classList.contains("tall"),cs=getComputedStyle(root),tab=parseFloat(getComputedStyle(document.querySelector(".tabbar")||root).height)||0;
    var w=tall?Math.min(innerWidth*.38,230):Math.min(innerWidth*.62,420),h=tall?w*14/9:w*9/16;
    corner="br"; root.removeAttribute("data-corner");
    pull={r:r,t:{w:w,x:innerWidth-w-10,y:innerHeight-tab-h-10},p:0};
    stick.style.height=r.height+"px"; root.classList.add("pull"); shell.classList.remove("ui");
    shell.style.cssText+=";position:fixed;margin:0;left:"+r.left+"px;top:"+r.top+"px;width:"+r.width+"px;height:"+r.height+"px;max-height:none;aspect-ratio:auto;transform-origin:0 0;z-index:1100;border-radius:14px;will-change:transform";
    fade=[].slice.call(document.querySelectorAll(".w-info,.w-side")); fade.forEach(function(e){ e.style.willChange="opacity"; });
    if(!frame) hide(sheet(o.list(),true)); pull.path=warmPath;
  }
  function endPull(){ root.classList.remove("pull"); stick.style.height=""; fade.forEach(function(e){ e.style.opacity=e.style.willChange=""; });
    ["position","margin","left","top","width","height","max-height","aspect-ratio","transform","transform-origin","z-index","border-radius","will-change"].forEach(function(k){ shell.style.removeProperty(k); }); }
  function settle(to){ var from=pull.p,t0=0,ms=Math.max(120,260*Math.abs(to-from)); pull.busy=true;
    requestAnimationFrame(function f(t){ t0=t0||t; var k=Math.min(1,(t-t0)/ms); k=1-Math.pow(1-k,3); pull.p=from+(to-from)*k; paint(pull.p); if(k<1) return requestAnimationFrame(f);
      var path=pull.path; pull=null;
      if(to){ endPull(); enter(path,true,false); } else { endPull(); frame.style.opacity=""; } }); }
  var g=null;                    // starts anywhere on the picture, the big buttons included, but not on the bar or menus
  shell.addEventListener("pointerdown",function(e){ if(e.pointerType==="mouse"||e.target.closest(".p-controls,.p-menu,.p-back,.p-note,.m-ctl,.upnext,.err-card,.prep")||on||docked||pull||g||vid.__adRunning||!shell.classList.contains("begun")) return; g={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,ly:e.clientY,lt:e.timeStamp,v:0}; });
  shell.addEventListener("pointermove",function(e){ if(!g||e.pointerId!==g.id) return; var dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!g.dir){ if(Math.abs(dx)+Math.abs(dy)<12) return; g.dir=Math.abs(dy)<Math.abs(dx)*1.1?"side":dy<0?"up":isFull()?"out":"down"; if(g.dir==="down") startPull(); }
    if(g.dir==="down"&&pull&&!pull.busy) setP(Math.max(0,Math.min(1,(dy-10)/Math.max(200,pull.t.y-pull.r.top))));
    var dt=e.timeStamp-g.lt; if(dt>16){ g.v=(e.clientY-g.ly)/dt; g.ly=e.clientY; g.lt=e.timeStamp; } });
  function lift(e){ if(!g||e.pointerId!==g.id) return; var dy=e.clientY-g.y,q=g; g=null; if(!q.dir) return;
    api.dragged=true; setTimeout(function(){ api.dragged=false; },80); var gone=e.type==="pointercancel";
    if(q.dir==="down"&&pull) settle(!gone&&(pull.p>.24||q.v>.5)?1:0);
    else if(q.dir==="up"&&!gone&&dy<-45&&!isFull()) o.full(); else if(q.dir==="out"&&!gone&&dy>50) o.full(); }
  shell.addEventListener("pointerup",lift); shell.addEventListener("pointercancel",lift);
  function isFull(){ return !!(document.fullscreenElement||document.webkitFullscreenElement); }

  // ── Scroll past the video while it plays and it waits in the corner (computers; on phones it stays at the top) ──
  var dockOff=false;
  function undockNow(){ if(!docked) return; docked=false; root.classList.remove("docked"); stick.style.height=""; }
  if(window.IntersectionObserver) new IntersectionObserver(function(l){ var e=l[l.length-1]; if(on||pull||isFull()) return;
    if(e.intersectionRatio>.25){ dockOff=false; if(docked) glide(undockNow); return; }
    var keep=true; try{ keep=localStorage.getItem("vv_keep")!=="0"; }catch(_){}
    if(docked||dockOff||!keep||e.boundingClientRect.top>0||vid.paused||vid.__adRunning||!shell.classList.contains("begun")) return;
    stick.style.height=stick.offsetHeight+"px"; glide(function(){ docked=true; root.classList.add("docked"); shell.classList.remove("ui"); });
  },{threshold:[0,.1,.25,.4]}).observe(stick);

  // Panels opened in the page behind ask the video to get out of the way.
  window.__miniUp=function(){ if(on&&corner.charAt(0)!=="t") glide(function(){ corner="tr"; root.setAttribute("data-corner",corner); },260); };
  var api={open:open,expand:expand,carry:carry,dragged:false,isOn:function(){ return on||docked; }};
  return api;
};
