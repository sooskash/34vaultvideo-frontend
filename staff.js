/* The bar that joins the owner pages together. */
(function(){
  var here=location.pathname.replace(/\.html$/,"").replace(/^\//,""),box=document.getElementById("staffNav"); if(!box) return;
  box.className="staff-nav"; box.setAttribute("aria-label","Owner tools");
  box.innerHTML='<div>'+[["admin","Add videos"],["moderation","Moderation"],["sourcing","Sourcing"],["studio","Reel studio"],["dashboard","Ad revenue"]].map(function(p){
    return '<a href="'+p[0]+'.html"'+(p[0]===here?' class="on" aria-current="page"':"")+'>'+p[1]+"</a>"; }).join("")+(function(){ try{ return localStorage.getItem("_vadminKey"); }catch(e){} }()?'<button type="button">Forget admin key</button>':"")+"</div>";
  var row=box.firstChild,on=row.querySelector(".on"),b=row.querySelector("button");
  if(b) b.addEventListener("click",function(){ if(window.logout) window.logout(); b.remove(); });
  var so=document.getElementById("logoutBtn"); try{ if(!so&&here==="dashboard") addEventListener("DOMContentLoaded",function(){ var x=document.getElementById("logoutBtn"); if(x){ x.textContent="Forget admin key"; x.hidden=!sessionStorage.getItem("adkey"); } }); }catch(e){}
  function line(){ tabLine(row); } line(); if(document.fonts) document.fonts.ready.then(line); addEventListener("resize",line);
  if(on) row.scrollLeft=on.offsetLeft-60;
})();
