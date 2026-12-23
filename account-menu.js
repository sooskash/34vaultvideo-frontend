/* Shared account menu for every 34VaultVideo page. Add `<div id="acctMount"></div>`
   in the header and `<script src="/account-menu.js?v=1"></script>` before </body>.
   Reads the shared 34Vault account (cross-domain cookie on api.34vault.com). */
(function () {
  var mount = document.getElementById("acctMount");
  if (!mount) return;
  var API = window.__API__ || "https://api.34vault.com";
  var MAIN = "https://34vault.com"; // Settings/account-security stay on the shared comic-site page

  // Styles live in base.css.
  var PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';
  mount.className = "acct";
  mount.innerHTML =
    '<button class="avatar-btn" id="avatarBtn" aria-label="Account" type="button" aria-haspopup="true">' + PERSON + '</button>' +
    '<div class="acct-menu" id="acctMenu" role="menu"></div>';
  var btn = mount.querySelector("#avatarBtn"), menu = mount.querySelector("#acctMenu");
  function esc(s) { return String(s || "").replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function toggle(v) { menu.classList.toggle("open", v === undefined ? !menu.classList.contains("open") : v); }
  btn.addEventListener("click", function (e) { e.stopPropagation(); toggle(); });
  document.addEventListener("click", function () { toggle(false); });
  menu.addEventListener("click", function (e) { e.stopPropagation(); });

  fetch(API + "/api/me", { credentials: "include" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (me) {
    if (me) {
      var initial = (me.displayName || "V").charAt(0).toUpperCase();
      var avHtml = me.avatarUrl ? '<img src="' + esc(me.avatarUrl) + '" alt="">' : initial;
      btn.innerHTML = avHtml;
      var isStaff = me.role === "OWNER" || me.role === "ADMIN";
      menu.innerHTML =
        '<div class="acct-head"><div class="av">' + avHtml + '</div><div><div class="acct-name">' + esc(me.displayName || "You") + '</div><div class="acct-sub">' + (isStaff ? esc(me.role) + ", 34Vault account" : "34Vault account") + '</div></div></div>' +
        '<a class="acct-item" href="profile.html">Profile</a>' +
        '<a class="acct-item" href="upload.html">Upload</a>' +
        '<a class="acct-item" href="index.html?saved=1">Saved</a>' +
        '<a class="acct-item" href="request.html">Requests</a>' +
        (isStaff ? '<a class="acct-item" href="admin.html">Admin</a>' : '') +
        '<a class="acct-item" href="' + MAIN + '/settings.html">Settings</a>' +
        '<button type="button" class="acct-item danger" id="acctLogout">Log out</button>';
      var lo = document.getElementById("acctLogout");
      if (lo) lo.onclick = function () { if (window.__ssoLogout) return window.__ssoLogout(); if (window.__clearAuthToken) window.__clearAuthToken(); fetch(API + "/api/auth/logout", { method: "POST", credentials: "include" }).catch(function () {}).then(function () { location.reload(); }); };
    } else {
      btn.innerHTML = PERSON;
      menu.innerHTML =
        '<a class="acct-item" href="auth.html">Log in</a>' +
        '<a class="acct-item" href="auth.html">Sign up</a>';
    }
  }).catch(function () {
    btn.innerHTML = PERSON;
    menu.innerHTML = '<a class="acct-item" href="auth.html">Log in</a>';
  });
})();
