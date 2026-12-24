/* Log in / join. Opens as a panel over the page you're on (window.vaultLogin), and is the whole of auth.html.
   vaultLogin({why:"one line on what it's for", next:"/where/to/go", follow:{slug,name}}) */
(function(){
"use strict";
var API=window.__API__||"https://api.34vault.com",G='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"/><path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"/></svg>';
var EYE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/><path class="off" d="M4 4l16 16"/></svg>'.replace(/\.500/g,".5");
function ls(k,v){ try{ if(v===undefined) return localStorage.getItem(k); localStorage.setItem(k,v); }catch(e){ return null; } }
function ss(k,v){ try{ v==null?sessionStorage.removeItem(k):sessionStorage.setItem(k,v); }catch(e){} }

function build(box,o){
  var mode=o.mode||"login",last=ls("vv_lm"),page=!!o.page;
  box.innerHTML='<div class="lg-dial">'+(window.__DIAL||"")+'</div><h2 class="lg-t"></h2><p class="lg-why"></p><div class="lg-err" role="alert" hidden></div>'+
    '<div class="lg-main"><button type="button" class="lg-g">'+G+'<span>Continue with Google</span>'+(last==="google"?'<small>You used this last time</small>':"")+'</button><div class="lg-or">or with your email</div>'+
    '<form novalidate><label class="lg-n" hidden>Display name<input name="name" autocomplete="nickname" maxlength="32"><i class="lg-h"></i></label>'+
    '<label>Email<input name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" value="'+String(o.email||ls("vv_em")||"").replace(/[<>"&]/g,"")+'"><i class="lg-h"></i></label>'+
    '<label class="lg-p">Password<span><input name="pw" type="password"><button type="button" class="lg-eye" aria-label="Show password">'+EYE+'</button></span><i class="lg-h"></i></label>'+
    '<button class="btn primary lg-go"></button></form><div class="lg-foot"><button type="button" class="lg-forgot">Forgot password?</button><button type="button" class="lg-swap"></button></div></div>';
  var q=function(s){ return box.querySelector(s); },f=q("form"),go=q(".lg-go"),err=q(".lg-err");
  function hint(n,t,bad){ var h=f[n].closest("label").querySelector(".lg-h"); h.textContent=t||""; h.className="lg-h"+(bad?" bad":""); f[n].setAttribute("aria-invalid",bad?"true":"false"); }
  function fail(t){ err.textContent=t; err.hidden=!t; if(t&&box.animate&&!matchMedia("(prefers-reduced-motion:reduce)").matches) err.animate([{transform:"translateX(-5px)"},{transform:"translateX(5px)"},{transform:"none"}],{duration:180}); }
  function set(m){ mode=m; fail(""); var j=m==="join",r=m==="forgot";
    q(".lg-t").textContent=j?"Create your account":r?"Reset your password":"Log in";
    q(".lg-why").textContent=r?"We'll email you a link to set a new one.":o.why||"Follow artists, get told about new videos, and send requests. One account for videos and comics.";
    q(".lg-n").hidden=!j; q(".lg-p").hidden=r; q(".lg-g").hidden=q(".lg-or").hidden=r;
    go.textContent=j?"Create account":r?"Email me the link":"Log in"; f.pw.autocomplete=j?"new-password":"current-password";
    ["name","email","pw"].forEach(function(n){ hint(n,""); }); if(j) hint("pw","At least 8 characters.");
    q(".lg-forgot").hidden=m!=="login"; q(".lg-swap").innerHTML=m==="login"?"New here? <b>Create an account</b>":r?"<b>Back to log in</b>":"Already have one? <b>Log in</b>"; }
  q(".lg-swap").onclick=function(){ set(mode==="login"?"join":"login"); };
  q(".lg-forgot").onclick=function(){ set("forgot"); f.email.focus(); };
  q(".lg-eye").onclick=function(){ var s=f.pw.type==="password"; f.pw.type=s?"text":"password"; this.classList.toggle("on",s); this.setAttribute("aria-label",s?"Hide password":"Show password"); f.pw.focus(); };
  f.addEventListener("input",function(e){ if(e.target.getAttribute("aria-invalid")==="true") hint(e.target.name,""); });
  f.pw.addEventListener("input",function(){ if(mode==="join"){ var n=8-f.pw.value.length; hint("pw",n>0?n+" more character"+(n===1?"":"s"):"Good."); } });
  var nt; f.name.addEventListener("input",function(){ clearTimeout(nt); var n=f.name.value.trim(); if(n.length<2) return hint("name",""); nt=setTimeout(function(){ fetch(API+"/api/check-name?name="+encodeURIComponent(n)).then(function(r){ return r.json(); }).then(function(d){ if(f.name.value.trim()===n) hint("name",d.available?"That name is free.":"Someone already has that name.",!d.available); }).catch(function(){}); },350); });

  // Come back here afterwards, and finish what they were doing.
  function remember(m){ ls("vv_lm",m); ss("vv_welcome","1"); if(o.follow) ss("vv_follow",JSON.stringify(o.follow)); }
  function dest(){ return new URL(o.next||location.pathname+location.search+(page?"":location.hash),location.href).href; }
  q(".lg-g").onclick=function(){
    if(window.__PREVIEW__) return fail("Google sign-in only works on the live site. Use your email here, or the sample account below.");
    remember("google"); this.classList.add("busy"); this.querySelector("span").textContent="Opening Google…";
    (window.__inMini?window.top:window).location.href=API+"/api/auth/google?return="+encodeURIComponent(dest().split("#")[0]);
  };
  f.addEventListener("submit",function(e){ e.preventDefault(); fail("");
    var em=f.email.value.trim(),pw=f.pw.value,nm=f.name.value.trim(),bad=null;
    if(!/^\S+@\S+\.\S+$/.test(em)){ hint("email","Enter a full email address.",true); bad=f.email; } else hint("email","");
    if(mode!=="forgot"){ if(!pw||(mode==="join"&&pw.length<8)){ hint("pw",mode==="join"?"Use at least 8 characters.":"Enter your password.",true); bad=bad||f.pw; } }
    if(mode==="join"){ if(nm.length<2){ hint("name","Pick a name, 2 characters or more.",true); bad=f.name; } else if(f.name.getAttribute("aria-invalid")==="true") bad=f.name; }
    if(bad) return bad.focus();
    var label=go.textContent,d=q(".dial"); go.disabled=true; go.textContent="One moment…"; if(d) d.classList.add("spin");
    fetch(API+(mode==="join"?"/api/auth/register":mode==="forgot"?"/api/auth/forgot-password":"/api/auth/login"),{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify(mode==="join"?{email:em,password:pw,displayName:nm}:mode==="forgot"?{email:em}:{email:em,password:pw})})
      .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(b){
        if(r.status===429) throw new Error("Too many tries. Wait 15 minutes, or use Google.");
        if(r.status===401) throw new Error("That email and password don't match. If you joined with Google, use the Google button.");
        if(r.status===409){ throw new Error("There's already an account with that email. Log in instead, or use Google if that's how you joined."); }
        if(!r.ok) throw new Error(b.error&&typeof b.error==="string"&&r.status<500?b.error:"The server had a problem. Try again in a minute."); return b; }); },function(){ throw new Error("No connection. Check your internet and try again."); })
      .then(function(b){
        if(mode==="forgot"){ box.innerHTML='<div class="lg-dial">'+(window.__DIAL||"")+'</div><h2 class="lg-t">Check your email</h2><p class="lg-why">If there is an account for that address, a link to set a new password is on its way. It works for 30 minutes.</p><button type="button" class="btn primary lg-go">Back to log in</button>'; box.querySelector(".lg-go").onclick=function(){ o.email=em; o.mode="login"; build(box,o); }; return; }
        window.__setAuthToken(b.token); ls("vv_em",em); remember("email"); go.textContent="You're in"; if(d){ d.classList.remove("spin"); d.classList.add("lg-open"); }
        setTimeout(function(){ if(window.__inMini) location.reload(); else window.__ssoAfterLogin(dest()); },420);
      }).catch(function(x){ fail(x.message); go.disabled=false; go.textContent=label; if(d) d.classList.remove("spin"); });
  });
  if(window.__PREVIEW__&&window.__sampleStart){ var s=document.createElement("button"); s.type="button"; s.className="btn"; s.style.cssText="width:100%;margin-top:14px"; s.textContent="Test site: use a sample account"; s.onclick=function(){ window.__sampleStart(o.next||"/profile.html"); }; q(".lg-main").appendChild(s); }
  set(mode); if(o.error) fail(o.error);
  if(matchMedia("(hover:hover)").matches) setTimeout(function(){ (f.email.value?f.pw:last==="google"?q(".lg-g"):f.email).focus({preventScroll:true}); },60);
}

window.vaultLogin=function(o){ o=o||{};
  var old=document.getElementById("lg"); if(old) old.remove();
  var d=document.createElement("dialog"); d.id="lg"; d.className="lg"; d.setAttribute("aria-label","Log in");
  d.innerHTML='<button type="button" class="lg-x" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><div class="lg-in"></div>';
  document.body.appendChild(d); build(d.querySelector(".lg-in"),o); d.showModal();
  try{ if(window.__inMini) window.top.__miniUp(); }catch(e){}      // a popped-out video would sit on the buttons
  function shut(){ d.classList.add("bye"); setTimeout(function(){ d.close(); d.remove(); },170); }
  d.querySelector(".lg-x").onclick=shut; d.addEventListener("cancel",function(e){ e.preventDefault(); shut(); }); d.addEventListener("click",function(e){ if(e.target===d) shut(); });
};
var p=document.getElementById("loginPage");
if(p){ var u=new URLSearchParams(location.search),n=u.get("next")||"/"; try{ n=new URL(n,location.origin+"/"); n=n.origin===location.origin?n.pathname+n.search+n.hash:"/"; }catch(e){ n="/"; }
  var E={no_code:"Google sign-in was cancelled.",token_fail:"Google didn't answer. Try again.",no_email:"Google didn't share an email address, so we can't sign you in that way.",deactivated:"This account has been deactivated. Email admin@34vault.com to bring it back.",oauth_fail:"Google sign-in didn't work. Try again."};
  build(p,{page:true,next:n,mode:u.get("mode")==="signup"?"join":"login",error:E[u.get("error")]||(u.get("error")?"That didn't work. Try again.":"")});
  if(!u.get("error")) fetch(API+"/api/me",{credentials:"include"}).then(function(r){ return r.ok?r.json():null; }).then(function(me){ if(me) location.replace(n); }).catch(function(){}); }
})();
