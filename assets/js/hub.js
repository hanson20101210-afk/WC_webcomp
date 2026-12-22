/* EventCompass hub: helpers shared by the home page and the explore page.
   Stored values use the same "wc." prefix as the competitions app. */
(function () {
  "use strict";

  var PREFIX = "wc.";

  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  window.HUB = {
    read: function (key, def) {
      try {
        var raw = window.localStorage.getItem(PREFIX + key);
        return raw == null ? def : JSON.parse(raw);
      } catch (e) { return def; }
    },
    write: function (key, val) {
      try { window.localStorage.setItem(PREFIX + key, JSON.stringify(val)); } catch (e) {}
    },
    esc: function (v) {
      return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    },
    today: function () {
      var d = new Date();
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    },
    fmtDate: function (iso) {
      var p = String(iso).split("-");
      var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
      return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    }
  };

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
  }
  applyTheme(window.HUB.read("theme", "light"));

  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("theme-toggle");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      window.HUB.write("theme", next);
    });
  });
})();
