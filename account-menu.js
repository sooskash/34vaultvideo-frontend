/* Shared account menu for every 34VaultVideo page. Add `<div id="acctMount"></div>`
   in the header and `<script src="/account-menu.js?v=1"></script>` before </body>.
   Reads the shared 34Vault account (cross-domain cookie on api.34vault.com). */
(function () {
  var mount = document.getElementById("acctMount");
  if (!mount) return;
  var API = window.__API__ || "https://api.34vault.com";

  // Styles live in base.css.
  var PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';
  mount.className = "acct";
  mount.innerHTML =
    '<button class="avatar-btn" id="avatarBtn" aria-label="Account" type="button" aria-haspopup="true">' + PERSON + '</button>' +
    '<div class="acct-menu" id="acctMenu" role="menu"></div>';
  var btn = mount.querySelector("#avatarBtn"), menu = mount.querySelector("#acctMenu");
  function esc(s) { return String(s || "").replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function toggle(v) { menu.classList.toggle("open", v === undefined ? !menu.classList.contains("open") : v); }
  btn.addEventListener("click", function (e) { e.stopPropagation(); if (matchMedia("(max-width:899px)").matches) { location.href = "/profile.html"; return; } toggle(); });
  document.addEventListener("click", function () { toggle(false); });
  menu.addEventListener("click", function (e) { e.stopPropagation(); });

  function guest() {
    var b = document.createElement("button"); b.type = "button"; b.className = "login-btn"; b.textContent = "Log in";
    b.onclick = function () { window.vaultLogin(); }; btn.style.display = "none"; mount.insertBefore(b, btn);
    menu.innerHTML = '<a class="acct-item" href="auth.html"><b>Log in or join</b></a><a class="acct-item" href="/?saved=1">Saved</a><a class="acct-item" href="profile.html#history">History</a><a class="acct-item" href="profile.html#settings">Settings</a>';
  }
  // Just logged in: say so, and finish the follow they were in the middle of.
  function welcome(me) {
    if (window.__authing) return;
    var w, f; try { w = sessionStorage.getItem("vv_welcome"); f = JSON.parse(sessionStorage.getItem("vv_follow") || "null"); sessionStorage.removeItem("vv_welcome"); sessionStorage.removeItem("vv_follow"); } catch (e) {}
    if (!w || !window.siteToast) return;
    if (!f) return window.siteToast("You're in, " + (me.displayName || "welcome"));
    fetch(API + "/api/video-follows", { credentials: "include" }).then(function (r) { return r.json(); }).then(function (d) {
      if ((d.follows || []).some(function (x) { return x.artistSlug === f.slug; })) return true;
      return fetch(API + "/api/video-follows", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ artistSlug: f.slug, artistName: f.name }) }).then(function (r) { return r.ok; });
    }).then(function (ok) { if (!ok) return; window.siteToast("You're in, and following " + f.name); var b = document.querySelector("#vFollow,#ahFollow"); if (b) { b.classList.add("on"); b.textContent = "Following"; } }).catch(function () {});
  }

  fetch(API + "/api/me", { credentials: "include" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (me) {
    if (me) {
      welcome(me);
      var initial = (me.displayName || "V").charAt(0).toUpperCase();
      var avHtml = me.avatarUrl ? '<img src="' + esc(me.avatarUrl) + '" alt="">' : initial;
      btn.innerHTML = avHtml;
      var isStaff = me.role === "OWNER" || me.role === "ADMIN";
      menu.innerHTML =
        '<div class="acct-head"><div class="av">' + avHtml + '</div><div><div class="acct-name">' + esc(me.displayName || "You") + '</div><div class="acct-sub">' + (isStaff ? (me.role === "OWNER" ? "Owner" : "Admin") + ", 34Vault account" : "34Vault account") + '</div></div></div>' +
        '<a class="acct-item" href="profile.html">Profile</a>' +
        '<a class="acct-item" href="/?saved=1">Saved</a>' +
        '<a class="acct-item" href="profile.html#history">History</a>' +
        '<a class="acct-item" href="request.html">Requests</a>' +
        '<a class="acct-item" href="upload.html">Upload</a>' +
        '<a class="acct-item" href="profile.html#settings">Settings</a>' +
        (isStaff ? '<a class="acct-item" href="admin.html">Admin</a>' : '') +
        '<button type="button" class="acct-item danger" id="acctLogout">Log out</button>';
      var lo = document.getElementById("acctLogout");
      if (lo) lo.onclick = function () { if (window.__ssoLogout) return window.__ssoLogout(); if (window.__clearAuthToken) window.__clearAuthToken(); fetch(API + "/api/auth/logout", { method: "POST", credentials: "include" }).catch(function () {}).then(function () { location.reload(); }); };
    } else {
      if (!window.__authing) try { sessionStorage.removeItem("vv_welcome"); sessionStorage.removeItem("vv_follow"); } catch (e) {}
      guest();
    }
  }).catch(function () {
    guest();
  });
})();
