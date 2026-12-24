/* Pop-out player: the video shrinks into a corner and keeps playing while the rest of the
   site opens behind it. The site runs in a full-size frame under the video, so nothing about
   the other pages changes; config.js makes video links inside that frame open normally. */
window.VaultMini=function(vid,shell,o){
  var root=document.documentElement,on=false,frame=null,scroll=0,watchUrl=location.href,watchTitle=document.title,corner="br",depth=-1;
  var I=function(p){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>'; };
  var ctl=document.createElement("div"); ctl.className="m-ctl";
  ctl.innerHTML='<button type="button" class="m-big" aria-label="Back to the video page">'+I('<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>')+'</button>'+
    '<button type="button" class="m-play" aria-label="Pause"></button><button type="button" class="m-x" aria-label="Close video">'+I('<path d="M6 6l12 12M18 6 6 18"/>')+'</button><div class="m-line"><i></i></div>';
  shell.appendChild(ctl);
  var play=ctl.querySelector(".m-play"),line=ctl.querySelector("i");
  function icon(){ var p=vid.paused||vid.ended; play.innerHTML=p?'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.2c0-1 1.1-1.6 2-1.1l11.5 7.8c.7.5.7 1.7 0 2.2L9 20.9c-.9.5-2-.1-2-1.1z"/></svg>':'<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5.5" y="3.5" width="4.6" height="17" rx="1.2"/><rect x="13.9" y="3.5" width="4.6" height="17" rx="1.2"/></svg>'; play.setAttribute("aria-label",p?"Play":"Pause"); }
  ["play","pause","ended"].forEach(function(n){ vid.addEventListener(n,icon); }); icon();
  vid.addEventListener("timeupdate",function(){ if(on&&vid.duration) line.style.width=vid.currentTime/vid.duration*100+"%"; });

  // Move between two places smoothly: measure before, change, then play the difference.
  function glide(change,ms){
    var a=shell.getBoundingClientRect(); change(); var b=shell.getBoundingClientRect();
    if(!shell.animate||!b.width||matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    shell.animate([{transformOrigin:"0 0",transform:"translate("+(a.left-b.left)+"px,"+(a.top-b.top)+"px) scale("+a.width/b.width+")"},{transformOrigin:"0 0",transform:"none"}],{duration:ms||340,easing:"cubic-bezier(.2,.85,.25,1)"});
  }
  function open(path,keep){
    if(on) return false;
    if(vid.__adRunning){ if(window.siteToast) siteToast("You can pop the video out once the ad ends"); return false; }
    on=true; depth=-1; scroll=scrollY; window.__mini=true;
    if(keep) try{ sessionStorage.setItem("vv_restore","1"); }catch(e){}
    frame=document.createElement("iframe"); frame.className="mini-browse"; frame.title="Browse videos"; frame.src=path||"/";
    frame.addEventListener("load",follow);
    if(document.fullscreenElement) document.exitFullscreen().catch(function(){});
    history.pushState({mini:1},"",path||"/");
    glide(function(){ document.body.appendChild(frame); root.classList.add("mini"); shell.classList.remove("ui"); });
    return true;
  }
  function follow(){           // keep the address bar and title in step with the page behind
    try{ var w=frame.contentWindow,l=w.location; if(l.origin!==location.origin) return;
      // number each page opened back there, so expanding can step over them all at once
      var st=w.history.state; if(st&&st.vvd!=null) depth=st.vvd; else { depth++; w.history.replaceState(Object.assign({},st,{vvd:depth}),""); }
      history.replaceState({mini:1},"",l.pathname+l.search+l.hash); document.title=frame.contentDocument.title; }catch(e){}
  }
  function leave(){ on=false; window.__mini=false; if(frame){ frame.remove(); frame=null; } root.classList.remove("mini"); shell.style.transform=""; document.title=watchTitle; scrollTo(0,scroll); }
  function expand(){           // step back to this page's own place in the history; popstate does the rest
    if(!on) return; if(depth<0){ history.back(); } else history.go(-(depth+1));
    setTimeout(function(){ if(on){ glide(leave); history.replaceState(null,"",watchUrl); } },450);
  }
  function close(){            // stop the video and carry on browsing, now without the frame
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
  shell.addEventListener("pointerdown",function(e){ if(!on||e.target.closest("button")) return; d={x:e.clientX,y:e.clientY,m:false,id:e.pointerId}; });
  addEventListener("pointermove",function(e){ if(!d) return; var x=e.clientX-d.x,y=e.clientY-d.y; if(!d.m&&Math.abs(x)+Math.abs(y)<8) return;
    if(!d.m){ d.m=true; try{ shell.setPointerCapture(d.id); }catch(_){} } shell.style.transform="translate("+x+"px,"+y+"px)"; });
  function drop(){ if(!d) return; var moved=d.m; d=null; if(!moved) return;
    var r=shell.getBoundingClientRect(); corner=(r.top+r.height/2<innerHeight/2?"t":"b")+(r.left+r.width/2<innerWidth/2?"l":"r");
    glide(function(){ shell.style.transform=""; root.setAttribute("data-corner",corner); },260); api.dragged=true; setTimeout(function(){ api.dragged=false; },80); }
  addEventListener("pointerup",drop); addEventListener("pointercancel",drop);

  // Leaving for another page of the site while a video plays: take it along.
  function carry(){ try{ if(localStorage.getItem("vv_keep")==="0") return false; }catch(e){} return !vid.paused&&!vid.ended&&!vid.__adRunning&&!on; }
  document.addEventListener("click",function(e){
    if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey) return;
    var a=e.target.closest&&e.target.closest("a[href]"); if(!a||a.target||a.hasAttribute("download")||!carry()) return;
    var u=new URL(a.href,location.href); if(u.origin!==location.origin||/^\/(watch|auth|vid|mp4|v)\b/.test(u.pathname)) return;
    e.preventDefault(); open(u.pathname+u.search+u.hash);
  });
  var f=document.getElementById("searchForm");
  if(f) f.addEventListener("submit",function(e){ var t=f.q.value.trim(); if(e.defaultPrevented||!t||!carry()) return; e.preventDefault(); open("/?q="+encodeURIComponent(t)); });

  var api={open:open,expand:expand,carry:carry,dragged:false,isOn:function(){ return on; }};
  return api;
};
