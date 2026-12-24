/* The owner menu: every tool for running the site, one tap away, with live numbers.
   Shown on the profile page and beside every owner page. */
(function(){
  var API=window.__API__||"https://api.34vault.com";
  var P={links:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',requests:'<path d="M21 12a8 8 0 0 1-8 8H4l1.8-3.2A8 8 0 1 1 21 12z"/><path d="M13 8.5v4M13 15.5h.01"/>',uploads:'<path d="M12 16V5M7.5 9 12 4.5 16.5 9M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 5a3.5 3.5 0 0 1 0 6.6M18 14.6c2.2.8 3.5 2.8 3.5 5.4"/>',add:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 8.5v7M8.5 12h7"/>',shield:'<path d="M12 3l8 3v6c0 4.5-3.3 7.8-8 9-4.7-1.2-8-4.5-8-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',money:'<path d="M12 3v18M16.5 7.5C16 6 14.3 5 12 5 9.5 5 7.5 6.2 7.5 8.3c0 4.7 9.3 2.2 9.3 7.2 0 2.2-2.1 3.5-4.8 3.5-2.6 0-4.5-1.2-5-3"/>',promo:'<path d="M4 10v4h3l7 4V6l-7 4zM17.5 9a4 4 0 0 1 0 6"/>',reel:'<rect x="6" y="3" width="12" height="18" rx="2.5"/><path d="M10.5 9.5v5l4-2.5z"/>',find:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'};
  window.hubIcon=function(p){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(P[p]||p)+"</svg>"; };
  var T=[["links","admin.html#links","X links","Clicks from your posts"],["requests","admin.html#requests","Requests","What people asked for"],["uploads","admin.html#uploads","Uploads to check","Approve or reject"],["users","admin.html#users","Users","Everyone who joined"],["money","dashboard.html","Ad revenue","Earnings by day"],["add","admin.html#add","Add videos","Paste links, host, backfill"],["shield","moderation.html","Moderation","Review, block, audit log"],["promo","admin.html#promo","Promo posts","Clips and Discord channels"],["reel","studio.html","Reel studio","Cut clips into reels"],["find","sourcing.html","Sourcing","Find what works on Instagram"]];
  function n(x){ return Number(x||0).toLocaleString(); }
  window.hubOwner=function(box,o){ o=o||{};
    box.innerHTML=T.map(function(t){ return '<a class="hm" href="'+t[1]+'" data-k="'+t[0]+'">'+window.hubIcon(t[0])+'<span>'+t[2]+'<small>'+t[3]+'</small></span><em></em></a>'; }).join("");
    var h={}; try{ var k=localStorage.getItem("_vadminKey"); if(k) h["x-admin-key"]=k; }catch(e){}
    function get(p){ return fetch(API+p,{credentials:"include",headers:h}).then(function(r){ if(!r.ok) throw 0; return r.json(); }); }
    function put(k,t,hot){ var e=box.querySelector('[data-k="'+k+'"] em'); if(e){ e.textContent=t; e.className=hot?"hot":""; } }
    get("/api/admin/link-clicks?days=7").then(function(d){ put("links",n(d.total)+" this week"); }).catch(function(){});
    get("/api/admin/video-requests").then(function(d){ var c=(d.requests||[]).filter(function(q){ return q.status==="OPEN"||q.status==="IN_REVIEW"; }).length; put("requests",c?c+" open":"None open",c>0); }).catch(function(){});
    get("/api/admin/video-uploads").then(function(d){ var c=(d.videos||[]).length; put("uploads",c?c+" waiting":"None waiting",c>0); }).catch(function(){});
    get("/api/admin/users?limit=1&offset=0").then(function(d){ if(d.total!=null) put("users",n(d.total)); }).catch(function(){});
    get("/api/admin/stats").then(function(d){ put("add",n(d.total)+" videos"); var m=d.moderation; if(m) put("shield",m.inReview?m.inReview+" waiting":"All clear",m.inReview>0); }).catch(function(){});
    get("/api/admin/ads/stats?range=7d").then(function(d){ var s=0; (d.daily||[]).forEach(function(r){ s+=Number(r.revenue||0); }); put("money","$"+s.toFixed(2)+" this week"); }).catch(function(){});
  };
})();
