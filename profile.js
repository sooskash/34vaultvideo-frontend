/* Profile: uploads, artists followed, history, requests, settings and owner tools.
   Everything saves through the same account endpoints the comics site uses. */
(function(){
"use strict";
var API=window.__API__||"https://api.34vault.com",ME=null;
var $=function(id){ return document.getElementById(id); };
var esc=function(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
var safeUrl=function(u){ return /^https?:\/\//i.test(String(u||""))?String(u):""; };
var get=function(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set=function(k,v){ try{ v==null?localStorage.removeItem(k):localStorage.setItem(k,v); }catch(e){} };
var X='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
function plural(n,w){ return n.toLocaleString()+" "+w+(n===1?"":"s"); }
function dur(s){ s=Math.floor(s||0); var h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=String(s%60).padStart(2,"0"); return h?h+":"+String(m).padStart(2,"0")+":"+x:m+":"+x; }

function api(path,o){
  o=o||{}; var h=o.form?{}:{"Content-Type":"application/json"};
  return fetch(API+path,{method:o.method||(o.body||o.form?"POST":"GET"),credentials:"include",headers:h,body:o.form||(o.body?JSON.stringify(o.body):undefined)})
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(d){
      if(r.ok) return d;
      var e=d.error; if(e&&typeof e==="object"){ var f=e.fieldErrors||{},k=Object.keys(f)[0]; e=k?f[k][0]:(e.formErrors||[])[0]; }
      var err=new Error(e||(r.status>=500?"The server had a problem. Try again in a minute.":"That didn't work. Try again.")); err.status=r.status; throw err;
    }); },function(){ throw new Error("No connection. Check your internet and try again."); });
}
function note(el,cls,t){ el.className="note "+(cls||""); el.textContent=t||""; }
function toast(t){ window.siteToast(t); }

/* ── who you are ── */
function face(el,label){ el.innerHTML=(ME.avatarUrl?'<img src="'+esc(ME.avatarUrl)+'" alt="">':esc((ME.displayName||"V").charAt(0).toUpperCase()))+(label?'<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19.5 8.5a2.8 2.8 0 0 0-4-4L4 16z"/></svg></span>':""); }
function drawMe(){
  face($("pfAv"),true); face($("pvAv"));
  var b=ME.bannerUrl?'url("'+ME.bannerUrl.replace(/["\\]/g,"")+'")':"";
  $("pfBanner").style.backgroundImage=b; $("pfBanner").classList.toggle("pic",!!b); $("pfBanner").innerHTML=window.__DIAL||"";
  $("pvBan").style.backgroundImage=b;
  document.querySelector('[data-drop=avatar]').hidden=!ME.avatarUrl; document.querySelector('[data-drop=banner]').hidden=!ME.bannerUrl; $("pvBan").hidden=!b;
  document.querySelector('[data-pick=avatar]').textContent=ME.avatarUrl?"Change picture":"Add a picture"; document.querySelector('[data-pick=banner]').textContent=b?"Change banner":"Add a banner";
  $("pfName").textContent=ME.displayName||"You";
  var bits=[]; if(ME.role==="OWNER"||ME.role==="ADMIN") bits.push(ME.role==="OWNER"?"Owner":"Admin");
  if(ME.memberNumber) bits.push("member "+Number(ME.memberNumber).toLocaleString());
  if(ME.createdAt) bits.push("here since "+new Date(ME.createdAt).toLocaleDateString(undefined,{month:"long",year:"numeric"}));
  var line=bits.join(", "); $("pfSince").textContent=line.charAt(0).toUpperCase()+line.slice(1);
  $("pfBio").textContent=ME.bio||""; $("pfBio").hidden=!ME.bio;
  var r=ME.rank; if(r&&r.name){ var e=Number(ME.exp||0),p=$("pfRank"); p.hidden=false;
    p.style.setProperty("--p",r.nextRankExp?Math.max(2,Math.min(100,(e-r.minExp)/(r.nextRankExp-r.minExp)*100)):100);
    p.innerHTML="<b>"+esc(r.name)+" rank</b>, "+plural(e,"point")+(r.nextRank?". "+(r.nextRankExp-e).toLocaleString()+" more for "+esc(r.nextRank):"")+"<i></i>"; }
}

/* ── tabs, with an address each (#settings) ── */
var order=[].map.call(document.querySelectorAll("#tabs [data-tab]"),function(b){ return b.dataset.tab; }),at="uploads";
function openTab(t,push){
  var b=document.querySelector('#tabs [data-tab="'+t+'"]'); if(!b||b.hidden) return;
  document.querySelector(".pf").style.setProperty("--dir",order.indexOf(t)<order.indexOf(at)?-1:1); at=t;
  document.querySelectorAll("#tabs [data-tab]").forEach(function(x){ x.classList.toggle("on",x===b); x.setAttribute("aria-selected",String(x===b)); });
  document.querySelectorAll(".pane").forEach(function(p){ p.classList.toggle("on",p.id==="pane-"+t); });
  tabLine($("tabs")); requestAnimationFrame(function(){ tabLine($("tabs")); }); var box=$("tabs"); box.scrollTo({left:b.offsetLeft-(box.clientWidth-b.offsetWidth)/2,behavior:push?"smooth":"auto"});
  if(push) history.replaceState(history.state,"","#"+t);
  if(t==="history") drawHistory();
  if(t==="admin") loadAdmin();
}
$("tabs").addEventListener("click",function(e){ var b=e.target.closest("[data-tab]"); if(b) openTab(b.dataset.tab,true); });
$("tabs").addEventListener("keydown",function(e){ var d=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0; if(!d) return; var v=[].filter.call(document.querySelectorAll("#tabs [data-tab]"),function(b){ return !b.hidden; }),n=v[v.findIndex(function(b){ return b.dataset.tab===at; })+d]; if(n){ openTab(n.dataset.tab,true); n.focus(); } });
addEventListener("hashchange",function(){ openTab(location.hash.slice(1)); });
document.fonts&&document.fonts.ready.then(function(){ tabLine($("tabs")); }); addEventListener("resize",function(){ tabLine($("tabs")); });

/* ── lists ── */
function cover(v){ return '<div class="c-cover"><img class="c-img" src="'+esc(v.thumbUrl&&!/^data:/.test(v.thumbUrl)?v.thumbUrl:"https://cdn.34vault.com/thumbs/"+encodeURIComponent(v.sourceId||"")+".jpg")+'" alt="" loading="lazy" referrerpolicy="no-referrer" onload="this.classList.add(\'in\')" onerror="this.style.visibility=\'hidden\'">'; }
function failed(el,again){ el.innerHTML='<p class="empty">This didn\'t load.</p><button type="button" class="btn sm">Try again</button>'; el.querySelector("button").onclick=again; }
function loadUploads(){
  return api("/api/me/video-uploads").then(function(d){ var l=Array.isArray(d.videos)?d.videos:[]; $("nUploads").textContent=l.length||"";
    $("uploadsList").innerHTML=l.length?'<div class="grid">'+l.map(function(v,i){ return '<div class="card" style="--i:'+i%4+'"><a class="card-link" href="/watch?slug='+encodeURIComponent(v.slug)+'">'+cover(v)+'<span class="c-state'+(v.approved?"":" wait")+'">'+(v.approved?"Live":"Being checked")+'</span></div><div class="c-title">'+esc(v.title)+'</div></a></div>'; }).join("")+"</div>"
      :'<p class="empty">You haven\'t uploaded anything yet.</p>';
  }).catch(function(){ failed($("uploadsList"),loadUploads); });
}
function loadFollows(){
  return api("/api/video-follows").then(function(d){ var l=Array.isArray(d.follows)?d.follows:[]; $("nFollows").textContent=l.length||"";
    $("followsList").innerHTML=l.length?l.map(function(f){ var n=f.artistName||f.artistSlug; return '<div class="row"><div class="row-av">'+esc(n.charAt(0))+'</div><a class="row-t" href="/?artist='+encodeURIComponent(f.artistSlug)+'">'+esc(n)+'</a><button type="button" class="btn sm" data-un="'+esc(f.artistSlug)+'">Unfollow</button></div>'; }).join("")
      :'<p class="empty">You aren\'t following anyone yet. Open an artist you like and press Follow.</p>';
  }).catch(function(){ failed($("followsList"),loadFollows); });
}
$("followsList").addEventListener("click",function(e){ var b=e.target.closest("[data-un]"); if(!b) return; b.disabled=true;
  api("/api/video-follows",{body:{artistSlug:b.dataset.un}}).then(function(){ toast("Unfollowed"); loadFollows(); }).catch(function(x){ b.disabled=false; toast(x.message); }); });
var ST={OPEN:"Open",IN_REVIEW:"Being looked at",DONE:"Added",REJECTED:"Turned down"};
function loadRequests(){
  return api("/api/me/video-requests").then(function(d){ var l=Array.isArray(d.requests)?d.requests:[]; $("nRequests").textContent=l.length||"";
    $("requestsList").innerHTML=l.length?l.map(function(q){ return '<div class="row"><div class="row-t">'+esc(q.title)+'</div><span class="row-s '+esc(q.status)+'">'+esc(ST[q.status]||q.status)+'</span></div>'; }).join(""):'<p class="empty">No requests yet. If something is missing from the library, ask for it.</p>';
  }).catch(function(){ failed($("requestsList"),loadRequests); });
}

/* ── watch history (this device only) ── */
function hist(){ try{ var h=JSON.parse(get("vv_hist")||"[]"); return Array.isArray(h)?h:[]; }catch(e){ return []; } }
function drawHistory(){
  var h=hist(),pos={}; try{ pos=JSON.parse(get("vv_pos")||"{}"); }catch(e){} $("histClear").hidden=!h.length;
  $("histList").innerHTML=h.length?'<div class="grid">'+h.map(function(v,i){ var p=v.d&&pos[v.id]?Math.min(100,pos[v.id][0]/v.d*100):0;
    return '<div class="card" style="--i:'+i%4+'"><a class="card-link" href="/watch?slug='+encodeURIComponent(v.s)+'">'+cover({thumbUrl:v.i})+(v.d?'<span class="c-dur">'+dur(v.d)+'</span>':"")+(p?'<i class="c-prog" style="width:'+Math.max(4,p)+'%"></i>':"")+'</div></a><div style="position:relative"><a class="card-link" tabindex="-1" href="/watch?slug='+encodeURIComponent(v.s)+'"><div class="c-title">'+esc(v.t)+'</div></a><button type="button" class="h-x" data-h="'+esc(v.s)+'" aria-label="Remove '+esc(v.t)+' from history">'+X+'</button><div class="c-sub">'+esc(v.by||"")+'</div></div></div>'; }).join("")+"</div>"
    :'<p class="empty">'+(get("vv_nohist")==="1"?"History is off. Turn it on under Settings, Watching.":"Nothing here yet. Videos you play will be listed here so you can find them again.")+"</p>";
}
$("histList").addEventListener("click",function(e){ var b=e.target.closest("[data-h]"); if(!b) return; set("vv_hist",JSON.stringify(hist().filter(function(x){ return x.s!==b.dataset.h; }))); var c=b.closest(".card"); c.style.transition="opacity .16s,transform .16s"; c.style.opacity=0; c.style.transform="scale(.9)"; setTimeout(function(){ document.querySelector(".pf").classList.add("still"); drawHistory(); },150); });
$("histClear").addEventListener("click",function(){ var old=get("vv_hist"),b=this; set("vv_hist",null); drawHistory(); b.hidden=false; b.textContent="Undo"; b.onclick=function(e){ e.stopImmediatePropagation(); set("vv_hist",old); done(); drawHistory(); }; var t=setTimeout(function(){ done(); drawHistory(); },6000); function done(){ clearTimeout(t); b.textContent="Clear all"; b.onclick=null; } });

/* ── settings: profile ── */
var fN=$("fName"),fB=$("fBio"),sp=$("saveProfile"),nameOk=true,tm;
function dirty(){ var n=fN.value.trim(),b=fB.value.trim(); sp.disabled=!(nameOk&&n.length>=2&&(n!==ME.displayName||b!==(ME.bio||""))); note($("nBio"),"",(280-fB.value.length)+" characters left"); }
fB.addEventListener("input",dirty);
fN.addEventListener("input",function(){
  var n=fN.value.trim(),el=$("nName"); clearTimeout(tm); nameOk=false; dirty();
  if(n===ME.displayName){ nameOk=true; note(el); return dirty(); }
  if(n.length<2) return note(el,"bad","Use at least 2 characters.");
  if(n.toLowerCase()===String(ME.displayName).toLowerCase()){ nameOk=true; note(el); return dirty(); }
  note(el,"","Checking…");
  tm=setTimeout(function(){ api("/api/check-name?name="+encodeURIComponent(n)).then(function(d){ if(fN.value.trim()!==n) return; nameOk=!!d.available; note(el,nameOk?"ok":"bad",nameOk?"That name is free.":"Someone already has that name."); dirty(); })
    .catch(function(){ nameOk=true; note(el); dirty(); }); },350);
});
sp.addEventListener("click",function(){ var body={},n=fN.value.trim(),b=fB.value.trim(); if(n!==ME.displayName) body.displayName=n; if(b!==(ME.bio||"")) body.bio=b; sp.disabled=true;
  api("/api/profile",{method:"PUT",body:body}).then(function(){ Object.assign(ME,body); drawMe(); note($("nName")); dirty(); toast("Changes saved"); }).catch(function(x){ note($("nName"),"bad",x.message); sp.disabled=false; }); });
$("sPrivate").addEventListener("change",function(){ var c=this; api("/api/profile",{method:"PUT",body:{isPrivate:c.checked}}).then(function(){ ME.isPrivate=c.checked; toast(c.checked?"Your profile is private":"Your profile is public"); }).catch(function(x){ c.checked=!c.checked; toast(x.message); }); });

/* ── settings: pictures, with a crop step ── */
var file=$("file"),kind="avatar",dlg=$("crop"),fr=$("cropF"),im=$("cropI"),zr=$("cropZ"),c={},pts={};
function pick(k){ kind=k; file.value=""; file.click(); }
document.addEventListener("click",function(e){ var p=e.target.closest("[data-pick]"),d=e.target.closest("[data-drop]"); if(p) pick(p.dataset.pick);
  if(d){ var k=d.dataset.drop+"Url",b={}; b[k]=null; d.disabled=true; api("/api/profile",{method:"PUT",body:b}).then(function(){ ME[k]=null; drawMe(); toast(d.dataset.drop==="avatar"?"Picture removed":"Banner removed"); }).catch(function(x){ toast(x.message); }).then(function(){ d.disabled=false; }); } });
$("pfAv").addEventListener("click",function(){ pick("avatar"); });
function place(){ c.s=c.min*c.z; c.x=Math.min(0,Math.max(c.w-im.naturalWidth*c.s,c.x)); c.y=Math.min(0,Math.max(c.h-im.naturalHeight*c.s,c.y)); im.style.transform="translate("+c.x+"px,"+c.y+"px) scale("+c.s+")"; }
function zoom(z,px,py){ z=Math.min(4,Math.max(1,z)); var k=z/c.z; c.x=px-(px-c.x)*k; c.y=py-(py-c.y)*k; c.z=z; zr.value=z; place(); }
file.addEventListener("change",function(){ var f=file.files[0]; if(!f) return; if(!/^image\/(jpeg|png|webp)$/.test(f.type)) return toast("Use a JPG, PNG or WebP picture");
  var u=URL.createObjectURL(f); im.onload=function(){ dlg.classList.toggle("wide",kind==="banner"); $("cropT").textContent=kind==="banner"?"Position your banner":"Position your picture"; dlg.showModal();
    c={w:fr.clientWidth,h:fr.clientHeight,z:1}; c.min=Math.max(c.w/im.naturalWidth,c.h/im.naturalHeight); c.x=(c.w-im.naturalWidth*c.min)/2; c.y=(c.h-im.naturalHeight*c.min)/2; zr.value=1; place(); };
  im.onerror=function(){ toast("That picture can't be opened"); }; im.src=u; });
fr.addEventListener("pointerdown",function(e){ fr.setPointerCapture(e.pointerId); pts[e.pointerId]=[e.clientX,e.clientY]; });
fr.addEventListener("pointermove",function(e){ var o=pts[e.pointerId]; if(!o) return; var ids=Object.keys(pts);
  if(ids.length>1){ var q=pts[ids.find(function(i){ return i!=e.pointerId; })],b=fr.getBoundingClientRect(),d0=Math.hypot(o[0]-q[0],o[1]-q[1]),d1=Math.hypot(e.clientX-q[0],e.clientY-q[1]); if(d0) zoom(c.z*d1/d0,(e.clientX+q[0])/2-b.left,(e.clientY+q[1])/2-b.top); }
  else { c.x+=e.clientX-o[0]; c.y+=e.clientY-o[1]; place(); } pts[e.pointerId]=[e.clientX,e.clientY]; });
["pointerup","pointercancel"].forEach(function(n){ fr.addEventListener(n,function(e){ delete pts[e.pointerId]; }); });
fr.addEventListener("wheel",function(e){ e.preventDefault(); var b=fr.getBoundingClientRect(); zoom(c.z*(e.deltaY<0?1.08:.93),e.clientX-b.left,e.clientY-b.top); },{passive:false});
zr.addEventListener("input",function(){ zoom(+zr.value,c.w/2,c.h/2); });
$("cropNo").addEventListener("click",function(){ dlg.close(); });
$("cropYes").addEventListener("click",function(){ var btn=this,W=kind==="banner"?1600:512,H=kind==="banner"?400:512,cv=document.createElement("canvas"),k=W/c.w; cv.width=W; cv.height=H; btn.disabled=true; btn.textContent="Saving…";
  var g=cv.getContext("2d"); g.imageSmoothingQuality="high"; g.drawImage(im,c.x*k,c.y*k,im.naturalWidth*c.s*k,im.naturalHeight*c.s*k);
  cv.toBlob(function(bl){ var fd=new FormData(),key=kind+"Url"; fd.append(kind,bl,kind+".jpg");
    api("/api/profile/"+kind,{form:fd}).then(function(d){ // the file keeps its name, so mark it new or browsers go on showing the old picture
      var b={}; b[key]=String(d[key]).split("?")[0]+"?v="+Date.now(); return api("/api/profile",{method:"PUT",body:b}).catch(function(){}).then(function(){ ME[key]=b[key]; });
    }).then(function(){ drawMe(); dlg.close(); toast(kind==="banner"?"Banner updated":"Picture updated"); }).catch(function(x){ toast(x.message); }).then(function(){ btn.disabled=false; btn.textContent="Use this"; URL.revokeObjectURL(im.src); });
  },"image/jpeg",.9); });

/* ── settings: colour ── */
var COL=[["#ecba58","34Vault gold"],["#f97316","Orange"],["#ef4444","Red"],["#ec4899","Pink"],["#a78bfa","Purple"],["#60a5fa","Blue"],["#22d3ee","Cyan"],["#4ade80","Green"],["#fde047","Yellow"],["#ffffff","White"]],colT;
function drawCols(){ var now=(get("accentColor")||COL[0][0]).toLowerCase(),known=COL.some(function(x){ return x[0]===now; });
  $("cols").innerHTML=COL.map(function(x){ return '<button type="button" style="--c:'+x[0]+'" data-c="'+x[0]+'" class="'+(x[0]===now?"on":"")+'" aria-label="'+x[1]+'" aria-pressed="'+(x[0]===now)+'"></button>'; }).join("")+'<label class="'+(known?"":"on")+'"><b>+</b><input type="color" value="'+(/^#[0-9a-f]{6}$/.test(now)?now:"#ecba58")+'" aria-label="Pick any colour"></label>'; }
function setCol(v,quiet){ var d=v===COL[0][0]; set("accentColor",d?null:v); window.__applyAccent(v); if(!quiet) drawCols(); clearTimeout(colT); if(!ME.id) return; colT=setTimeout(function(){ api("/api/profile",{method:"PUT",body:{accentColor:d?null:v}}).then(function(){ toast("Colour saved"); }).catch(function(x){ toast(x.message); }); },quiet?600:0); }
$("cols").addEventListener("click",function(e){ var b=e.target.closest("[data-c]"); if(b) setCol(b.dataset.c); });
$("cols").addEventListener("input",function(e){ if(e.target.type==="color") setCol(e.target.value.toLowerCase(),true); });
$("cols").addEventListener("change",function(e){ if(e.target.type==="color") drawCols(); });
$("colReset").addEventListener("click",function(){ setCol(COL[0][0]); });

/* ── settings: watching ── */
document.querySelectorAll("[data-flag]").forEach(function(i){ i.checked=get(i.dataset.flag)!=="0"; i.addEventListener("change",function(){ set(i.dataset.flag,i.checked?"1":"0"); toast("Saved"); }); });
document.querySelectorAll("[data-val]").forEach(function(s){ var v=get(s.dataset.val); if(v&&[].some.call(s.options,function(o){ return o.value===v; })) s.value=v; s.addEventListener("change",function(){ set(s.dataset.val,s.value); toast("Saved"); }); });
$("sHist").checked=get("vv_nohist")!=="1"; $("sHist").addEventListener("change",function(){ set("vv_nohist",this.checked?null:"1"); toast(this.checked?"History is on":"History is off"); });
function blocked(){ try{ var b=JSON.parse(get("vv_blocked")||"[]"); return Array.isArray(b)?b:[]; }catch(e){ return []; } }
function drawTags(){ var b=blocked(); $("tagbox").innerHTML=b.map(function(t){ return '<button type="button" data-t="'+esc(t)+'" aria-label="Show '+esc(t)+' again">'+esc(t)+X+"</button>"; }).join(""); $("tagbox").hidden=!b.length; }
$("tagbox").addEventListener("click",function(e){ var b=e.target.closest("[data-t]"); if(!b) return; set("vv_blocked",JSON.stringify(blocked().filter(function(t){ return t!==b.dataset.t; }))); drawTags(); toast("Showing "+b.dataset.t+" again"); });
$("tagForm").addEventListener("submit",function(e){ e.preventDefault(); var t=$("tagIn").value.trim().toLowerCase(),b=blocked(); if(!t) return; if(b.indexOf(t)<0) b.push(t); set("vv_blocked",JSON.stringify(b)); $("tagIn").value=""; drawTags(); toast("Hiding "+t); });
$("tagIn").addEventListener("focus",function once(){ this.removeEventListener("focus",once); try{ var l=(JSON.parse(get("vv_tags_v1")||"null")||{}).d||{}; l=Array.isArray(l)?l:l.tags||[]; $("tagList").innerHTML=l.slice(0,400).map(function(t){ return '<option value="'+esc(t.name||t.tag||(typeof t==="string"?t:""))+'">'; }).join(""); }catch(e){} });

/* ── settings: password, report, account ── */
$("pwForm").addEventListener("submit",function(e){ e.preventDefault(); var n=$("nPw"),f=this,b=f.querySelector(".btn"); if($("pw1").value.length<8) return note(n,"bad","Use at least 8 characters."); if($("pw1").value!==$("pw2").value) return note(n,"bad","The two new passwords don't match."); b.disabled=true; note(n);
  api("/api/auth/change-password",{body:{currentPassword:$("pw0").value,newPassword:$("pw1").value}}).then(function(){ f.reset(); toast("Password changed"); }).catch(function(x){ note(n,"bad",x.message); }).then(function(){ b.disabled=false; }); });
$("bugForm").addEventListener("submit",function(e){ e.preventDefault(); var n=$("nBug"),f=this,b=f.querySelector(".btn"); b.disabled=true;
  api("/api/requests",{body:{type:"FIX",title:$("bT").value.trim(),notes:$("bD").value.trim()+"\n\nSent from 34vaultvideo.com"}}).then(function(){ f.reset(); note(n,"ok","Sent. Thank you."); }).catch(function(x){ note(n,"bad",x.message); }).then(function(){ b.disabled=false; }); });
$("logoutBtn").addEventListener("click",function(){ window.__ssoLogout(); });
$("deactBtn").addEventListener("click",function(){ $("deactIn").value=""; $("deactYes").disabled=true; note($("nDe"),"bad"); $("deact").showModal(); });
$("deactNo").addEventListener("click",function(){ $("deact").close(); });
$("deactIn").addEventListener("input",function(){ $("deactYes").disabled=this.value.trim()!==ME.displayName; });
$("deactYes").addEventListener("click",function(){ var b=this; b.disabled=true; api("/api/profile/deactivate",{body:{reason:"User requested deactivation from the video site"}}).then(function(){ window.__clearAuthToken(); location.href="/"; }).catch(function(x){ note($("nDe"),"bad",x.message); b.disabled=false; }); });

/* ── owner tools ── */
var adminOn=false;
function show(el,k,t){ el.className="msg "+k; el.textContent=t; }
function loadAdmin(){ if(adminOn) return; adminOn=true;
  api("/api/admin/stats").then(function(s){ var n=$("adminStats").querySelectorAll("b"); [s.total,s.hosted,s.categories,s.artists].forEach(function(v,i){ n[i].textContent=v==null?"–":Number(v).toLocaleString(); }); }).catch(function(){});
  queues();
  api("/api/admin/clips").then(function(d){ var l=Array.isArray(d.clips)?d.clips:[]; $("clipCount").textContent=l.length||""; if(l.length) $("clipsList").innerHTML=l.map(function(c){ return '<div class="row"><div class="row-t">'+esc(c.key.replace(/^clips\//,""))+'<small>'+(c.sizeBytes/1048576).toFixed(1)+' MB</small></div><a class="btn sm" href="'+esc(safeUrl(c.url))+'" target="_blank" rel="noopener">Open</a></div>'; }).join(""); }).catch(function(){});
}
function queues(){
  api("/api/admin/video-uploads").then(function(d){ var l=Array.isArray(d.videos)?d.videos:[]; $("upCount").textContent=l.length||"";
    $("modUploads").innerHTML=l.length?l.map(function(v){ return '<div class="row"><a class="row-th" href="/watch?slug='+encodeURIComponent(v.slug)+'" target="_blank" rel="noopener"><img src="'+esc(v.thumbUrl||"https://cdn.34vault.com/thumbs/"+encodeURIComponent(v.sourceId||"")+".jpg")+'" onerror="this.style.display=\'none\'" alt="" referrerpolicy="no-referrer"></a><div class="row-t">'+esc(v.title)+'<small>by '+esc((v.artists&&v.artists[0])||"unknown")+'</small></div><button type="button" class="btn primary sm" data-up="'+(Number(v.id)||0)+'" data-act="approve">Approve</button><button type="button" class="btn sm" data-up="'+(Number(v.id)||0)+'" data-act="reject">Reject</button></div>'; }).join(""):'<p class="empty">Nothing waiting for review.</p>'; }).catch(function(){ failed($("modUploads"),queues); });
  api("/api/admin/video-requests").then(function(d){ var l=(Array.isArray(d.requests)?d.requests:[]).filter(function(q){ return q.status==="OPEN"||q.status==="IN_REVIEW"; }); $("rqCount").textContent=l.length||"";
    $("modRequests").innerHTML=l.length?l.map(function(q){ var u=safeUrl(q.sourceUrl),s=/^https:\/\/(www\.)?rule34video\.com\//i.test(u); return '<div class="row" style="flex-wrap:wrap"><div class="row-t">'+esc(q.title)+(u?'<small><a href="'+esc(u)+'" target="_blank" rel="noopener" style="color:var(--accent)">Open the link</a></small>':"")+'</div>'+(s?'<button type="button" class="btn primary sm" data-scrape="'+esc(q.id)+'" data-url="'+esc(u)+'">Add it</button>':"")+'<button type="button" class="btn sm" data-rq="'+esc(q.id)+'" data-st="DONE">Done</button><button type="button" class="btn sm" data-rq="'+esc(q.id)+'" data-st="REJECTED">Reject</button></div>'; }).join(""):'<p class="empty">No open requests.</p>'; }).catch(function(){ failed($("modRequests"),queues); });
}
$("pane-admin").addEventListener("click",function(e){ var b=e.target.closest("[data-up],[data-rq],[data-scrape]"); if(!b) return; b.disabled=true; var d=b.dataset,p;
  if(d.up) p=api("/api/admin/video-uploads/"+d.up,{body:{action:d.act}}).then(function(){ toast(d.act==="approve"?"Approved":"Rejected"); });
  else if(d.rq) p=api("/api/admin/video-requests/"+d.rq,{body:{status:d.st}}).then(function(){ toast(d.st==="DONE"?"Marked done":"Rejected"); });
  else p=api("/api/admin/scrape",{body:{url:d.url,pages:1}}).then(function(){ return api("/api/admin/video-requests/"+d.scrape,{body:{status:"DONE"}}); }).then(function(){ toast("Adding it now"); });
  p.catch(function(x){ toast(x.message); }).then(queues); });
$("btnDeepScrape").addEventListener("click",function(){ var b=this,m=$("adminMsg"); b.disabled=true; show(m,"busy","Working out where to pick up…");
  api("/api/admin/scrape",{body:{url:"https://rule34video.com/latest-updates/",all:true,autoStart:true,maxPages:200}}).then(function(d){ show(m,"ok","Started on pages "+d.startPage+" to "+d.endPage+". New videos will appear over the next while."); }).catch(function(x){ show(m,"err",x.message); }).then(function(){ b.disabled=false; }); });
$("btnPromoBackfill").addEventListener("click",function(){ var b=this,m=$("promoMsg"); b.disabled=true; show(m,"busy","Starting…");
  api("/api/admin/promo/backfill",{body:{perChannel:6}}).then(function(d){ show(m,"ok","Filling "+plural(Number(d.channels)||0,"channel")+" with "+d.perChannel+" videos each over the next few minutes."); }).catch(function(x){ show(m,"err",x.message); }).then(function(){ b.disabled=false; }); });

/* ── start ── */
api("/api/me").then(function(m){ ME=m; $("main").hidden=false; drawMe();
  fN.value=ME.displayName||""; fB.value=ME.bio||""; dirty(); $("sPrivate").checked=!!ME.isPrivate; drawCols(); drawTags();
  $("acctMail").textContent=(ME.email||"")+(ME.email&&ME.emailVerified===false?" (not confirmed yet)":""); if(ME.isPlus) $("plusBtn").textContent="Manage your Plus";
  if(ME.role==="OWNER"||ME.role==="ADMIN") $("tabAdmin").hidden=false;
  openTab(location.hash.slice(1)||"uploads"); tabLine($("tabs"));
  Promise.all([loadUploads(),loadFollows(),loadRequests()]).then(function(){ tabLine($("tabs")); });
}).catch(function(e){
  if(e.status!==401){ $("gate").hidden=false; $("gate").querySelector("p").textContent=e.message; return; }
  // Not logged in: history and everything saved on this device still work.
  ME={}; $("main").hidden=false; $("guestBar").hidden=false; $("pfBanner").innerHTML=window.__DIAL||"";
  $("pfName").textContent="Not logged in"; $("pfSince").textContent="Log in to follow artists, upload videos and send requests.";
  $("pfAv").innerHTML='<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.400 3.600-7 8-7s8 2.600 8 7"/></svg>'.replace(/(\.\d)00/g,"$1"); $("pfAv").disabled=true;
  ["uploads","following","requests"].forEach(function(t){ document.querySelector('#tabs [data-tab="'+t+'"]').hidden=true; });
  document.querySelectorAll("[data-acct]").forEach(function(x){ x.hidden=true; });
  $("guestIn").onclick=function(){ window.vaultLogin({}); };
  if(window.__PREVIEW__&&window.__sampleStart){ $("trySample").hidden=false; $("trySample").onclick=function(){ window.__sampleStart("/profile.html"); }; }
  drawCols(); drawTags(); var h=location.hash.slice(1); openTab(h==="settings"?h:"history");
});
})();
