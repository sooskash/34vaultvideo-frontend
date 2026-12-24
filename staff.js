/* Owner pages: the same menu as on your profile. Beside the page on a computer; on a phone, a way back to it. */
(function(){
  var here=location.pathname.replace(/\.html$/,"").replace(/^\//,""),box=document.getElementById("staffNav"); if(!box) return;
  box.className="side"; box.setAttribute("aria-label","Run the site");
  box.innerHTML='<a class="side-me" href="profile.html"></a><h2>Run the site</h2><div class="side-rows"></div>'+(function(){ try{ return localStorage.getItem("_vadminKey"); }catch(e){} }()?'<button type="button" class="hm" id="forgetKey">Forget admin key</button>':"");
  box.querySelector(".side-me").innerHTML=window.hubIcon('<path d="m14.5 5-7 7 7 7"/>')+"Your profile";
  window.hubOwner(box.querySelector(".side-rows"));
  var K={moderation:"shield",sourcing:"find",studio:"reel",dashboard:"money"};
  window.staffMark=function(k){ box.querySelectorAll(".hm").forEach(function(a){ var on=a.dataset.k===k; a.classList.toggle("on",on); if(on) a.setAttribute("aria-current","page"); else a.removeAttribute("aria-current"); }); };
  if(K[here]) window.staffMark(K[here]);
  document.body.classList.add("sided"); if(here!=="admin"){ var b=document.createElement("a"); b.className="staff-back"; b.href="admin.html"; b.innerHTML=window.hubIcon('<path d="m14.5 5-7 7 7 7"/>')+"All tools"; box.after(b); }
  var pb=document.getElementById("paneBack");
  var f=document.getElementById("forgetKey"); if(f) f.addEventListener("click",function(){ if(window.logout) window.logout(); f.remove(); });
  addEventListener("DOMContentLoaded",function(){
    var p=document.getElementById("paneBack"); if(p) p.innerHTML=window.hubIcon('<path d="m14.5 5-7 7 7 7"/>');
    var x=document.getElementById("logoutBtn"); if(x&&here==="dashboard"){ x.textContent="Forget admin key"; try{ x.hidden=!sessionStorage.getItem("adkey"); }catch(e){} }
    // Test site: a way in without signing in
    if(window.__PREVIEW__&&!window.__sample){ var g=document.querySelector(".gate"); if(!g) return; var t=document.createElement("button"); t.type="button"; t.className="btn"; t.style.cssText="width:100%;margin-top:14px"; t.textContent="Test site: open with a sample account"; t.onclick=function(){ window.__sampleStart(location.pathname+location.hash); }; g.appendChild(t); }
  });
})();
