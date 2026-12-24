/* Test site only (*.pages.dev): a made-up owner account, so profile, settings and the owner
   pages can be seen without signing in. Every save, approve or delete is answered here in the
   browser; nothing reaches the real API. Videos shown in the lists are the real public ones. */
(function(){
  if(!window.__PREVIEW__) return;
  var KEY="vv_sample",on=false; try{ on=localStorage.getItem(KEY)==="1"; }catch(e){}
  window.__sample=on;
  window.__sampleStart=function(to){ try{ localStorage.setItem(KEY,"1"); }catch(e){} location.href=to||"/profile.html"; };
  window.__sampleStop=function(){ try{ localStorage.removeItem(KEY); localStorage.removeItem("vv_sample_me"); }catch(e){} location.href="/"; };
  if(!on) return;
  var API=window.__API__,real=window.fetch,day=864e5,now=Date.now(),iso=function(d){ return new Date(now-d*day).toISOString(); };
  var ME={id:"sample",userNumber:1,memberNumber:1,email:"sample@example.com",displayName:"Sample Owner",bio:"This is a sample account. Change anything you like, none of it is real.",avatarUrl:null,bannerUrl:null,accentColor:null,role:"OWNER",isPlus:true,emailVerified:true,createdAt:"2025-06-01T12:00:00Z",isPrivate:false,exp:1240,rank:{name:"Gold",color:"#ffd700",minExp:500,nextRank:"Platinum",nextRankExp:2000}};
  try{ Object.assign(ME,JSON.parse(localStorage.getItem("vv_sample_me")||"{}")); }catch(e){}
  function keep(p){ Object.assign(ME,p); var s={}; ["displayName","bio","avatarUrl","bannerUrl","accentColor","isPrivate"].forEach(function(k){ s[k]=ME[k]; }); try{ localStorage.setItem("vv_sample_me",JSON.stringify(s)); }catch(e){} }
  var vids=null; function videos(){ return vids||(vids=real(API+"/api/videos?all=1&limit=24&sort=new").then(function(r){ return r.json(); }).then(function(d){ return d.videos||[]; }).catch(function(){ return []; })); }
  function J(d,s){ return new Response(JSON.stringify(d),{status:s||200,headers:{"Content-Type":"application/json"}}); }
  function dayStr(i){ return iso(i).slice(0,10); }
  function staffVideo(v,vis,done){ return Object.assign({},v,{visibility:vis,approved:true,reviewStatus:done?"APPROVED":"UNREVIEWED",done:!!done,reviewedByName:done?"Sample Owner":null,visibilityReason:vis==="PUBLIC"?null:"Sample entry",createdAt:v.createdAt||iso(1)}); }
  function answer(path,m,q,body){
    if(path==="/api/me") return ME;
    if(path==="/api/me/notifications") return {unread:2,notifications:[{title:"New video from an artist you follow",message:"This is what a notification looks like",link:"/",read:false},{title:"Your request was added",message:"Sample request",link:"/profile.html#requests",read:false}]};
    if(path==="/api/me/notifications/read") return {ok:true};
    if(path==="/api/profile"&&m==="PUT"){ keep(body||{}); return Object.assign({ok:true},ME); }
    if(path==="/api/profile/avatar"||path==="/api/profile/banner"){ var k=path.split("/").pop(),f=body&&body.get&&body.get(k); return new Promise(function(r){ var fr=new FileReader(); fr.onload=function(){ var o={ok:true}; o[k+"Url"]=fr.result; r(o); }; fr.readAsDataURL(f); }); }
    if(path==="/api/check-name") return {available:!/^(admin|owner|34vault)$/i.test(q.get("name")||"")};
    if(path==="/api/auth/change-password"||path==="/api/profile/deactivate"||path==="/api/auth/logout") return {ok:true};
    if(path==="/api/video-follows"){ if(m==="POST"){ var F=window.__sf=window.__sf||{}; F[body.artistSlug]=!F[body.artistSlug]; return {following:F[body.artistSlug]}; }
      return videos().then(function(v){ var s={},l=[]; v.forEach(function(x){ var n=(x.artists||[])[0],g=(x.artistSlugs||[])[0]; if(g&&!s[g]&&n!=="Unknown Artist"&&l.length<6){ s[g]=1; l.push({artistSlug:g,artistName:n}); } }); return {follows:l}; }); }
    if(path==="/api/me/video-uploads") return videos().then(function(v){ return {videos:v.slice(0,3).map(function(x,i){ return Object.assign({},x,{approved:i<2}); })}; });
    if(path==="/api/me/video-requests") return {requests:[{title:"Sample request, still open",status:"OPEN"},{title:"Sample request, added",status:"DONE"}]};
    if(path==="/api/requests"||path==="/api/video-requests") return {ok:true,id:"sample"};
    if(path.indexOf("/api/admin/")) return undefined;
    // ── owner pages ──
    if(m!=="GET"){ if(window.siteToast) window.siteToast("Sample account: nothing on the real site changed"); return {ok:true,startPage:880,endPage:1080,channels:4,perChannel:6,added:1,updated:1,matched:12,wouldChange:12,following:true}; }
    if(path==="/api/admin/stats") return {total:30994,hosted:12,unhosted:0,categories:48,artists:4613,moderation:{visibility:{PUBLIC:30994},removed:118,inReview:3,blocked:41,done:260}};
    if(path==="/api/admin/link-clicks"){ var n=+q.get("days")||7,by=[]; for(var i=0;i<n;i++) by.push({day:dayStr(i),source:"x",clicks:40+((i*37)%90)}); return videos().then(function(v){ return {total:by.reduce(function(a,b){ return a+b.clicks; },0),byDay:by,bySource:[{source:"x",clicks:410},{source:"tg",clicks:96},{source:"dc",clicks:38}],byVideo:v.slice(0,4).map(function(x,i){ return {videoId:x.id,title:x.title,clicks:88-i*17,code:"sample"+i}; })}; }); }
    if(path==="/api/admin/video-uploads") return videos().then(function(v){ return {videos:v.slice(3,5)}; });
    if(path==="/api/admin/video-requests") return {requests:[{id:"s1",title:"Sample request with a link",status:"OPEN",sourceUrl:"https://rule34video.com/video/1/sample/",createdAt:iso(1)},{id:"s2",title:"Sample request, finished",status:"DONE",createdAt:iso(4)}]};
    if(path==="/api/admin/users") return {total:3,users:[["Sample Owner","OWNER"],["Sample Member","USER"],["Sample Plus Member","USER"]].map(function(u,i){ return {id:"u"+i,memberNumber:i+1,displayName:u[0],role:u[1],isPlus:i===2,email:"sample"+i+"@example.com",emailVerified:true,createdAt:iso(90-i*20)}; })};
    if(path==="/api/admin/clips") return {clips:[]};
    if(path==="/api/admin/moderation/stats") return {role:"OWNER",visibility:{PUBLIC:30994,ADMIN_ONLY:118,REVIEW_QUEUE:3,BLOCKED:41},publicProhibited:{flagged:0,byClass:{},sampled:2000}};
    if(path==="/api/admin/moderation/log") return videos().then(function(v){ return {entries:v.slice(0,5).map(function(x,i){ return {createdAt:iso(i),actorName:"Sample Owner",action:"visibility",fromState:"REVIEW_QUEUE",toState:i%2?"BLOCKED":"PUBLIC",videoSlug:x.slug,reason:"Sample entry"}; })}; });
    if(path==="/api/admin/videos"){ var vis=String(q.get("visibility")||"public").toUpperCase(); return videos().then(function(v){ var l=vis==="REVIEW_QUEUE"?v.slice(5,8):vis==="BLOCKED"?v.slice(8,10):v.slice(0,12); return {videos:l.map(function(x,i){ return staffVideo(x,vis==="ALL"?"PUBLIC":vis,vis==="PUBLIC"&&i%2); }),total:l.length}; }); }
    if(path==="/api/admin/sourcing") return videos().then(function(v){ return {pages:[{username:"sample_page",label:"3D reels",count:24,fetchedAt:iso(.2)},{username:"another_page",count:11,stale:true,fetchedAt:iso(3)}],feed:v.slice(10,16).map(function(x,i){ return {sourceName:x.title,onSite:i%2===0,match:{slug:x.slug,title:x.title},plays:120000-i*15000,likes:4200-i*300,durationSec:24,user:"sample_page",thumb:x.thumbUrl}; })}; });
    if(path==="/api/admin/templates") return {templates:[]};
    if(path==="/api/admin/reel/library") return {reels:[]};
    if(path==="/api/admin/ads/stats"){ var d=[],N=q.get("range")==="1d"?1:q.get("range")==="30d"?30:7; for(var j=0;j<N;j++) d.push({date:dayStr(j),network:"ExoClick",revenue:.5+((j*7)%5)/6,impressions:7000+((j*911)%4200),clicks:40+j%9}); return {from:dayStr(N-1),to:dayStr(0),pulledAt:iso(0),reporting:{ExoClick:"live"},daily:d,zones:[{network:"ExoClick",label:"Banner 300x250 (sample)",impressions:31000,clicks:90,ecpm:.099,revenue:3.07},{network:"ExoClick",label:"Recommendation widget (sample)",impressions:44000,clicks:70,ecpm:.05,revenue:2.2},{network:"ExoClick",label:"Pre-roll (sample)",impressions:9000,clicks:210,ecpm:.11,revenue:.99}]}; }
    return {ok:true};
  }
  window.fetch=function(u,o){
    try{ var url=new URL(typeof u==="string"?u:u.url,location.href),a=new URL(API);
      if(url.origin===a.origin&&url.pathname.indexOf(a.pathname+"/api/")===0){
        var p=url.pathname.slice(a.pathname.length),m=((o&&o.method)||"GET").toUpperCase(),b=o&&o.body; if(typeof b==="string") try{ b=JSON.parse(b); }catch(e){}
        var r=answer(p,m,url.searchParams,b);
        // anything else that would write is stopped here too; only public reading goes through
        if(r===undefined&&m!=="GET") r={ok:true};
        if(r!==undefined) return Promise.resolve(r).then(function(d){ return J(d); });
      } }catch(e){ console.error("sample account",e); }
    return real.apply(this,arguments);
  };
  addEventListener("DOMContentLoaded",function(){ if(window.__inMini) return; var b=document.createElement("div"); b.className="sample-bar"; b.innerHTML='<span title="Nothing you press changes the real site">Sample account</span><button type="button">Leave</button>'; b.querySelector("button").onclick=window.__sampleStop; document.body.appendChild(b); });
})();
