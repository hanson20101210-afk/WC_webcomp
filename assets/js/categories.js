/* EventCompass explore page: a 2x2 grid of section tiles.
   Each tile opens that section's own page. Items inside a tile open their own page.
   Pins are stored in this browser only ("wc.hub.pins"). */
(function () {
  "use strict";

  var HUB = window.HUB;
  var ROW_H = 56;           // fixed row height in px, must match .tile-row in hub.css
  var PREVIEW = 4;          // rows used before the tile has been measured
  var profile = HUB.read("hub.profile", null);
  var pins = HUB.read("hub.pins", []);
  var query = "";
  var today = HUB.today();

  var root = document.getElementById("sections");
  var search = document.getElementById("cat-search");
  var pageSub = document.getElementById("page-sub");

  // Competitions: the earliest registration deadline or event date that is still ahead.
  // Age filtering only affects the Upcoming list, so pinned items always stay visible.
  function competitionItems() {
    var age = profile && profile.age;
    return (window.WC_DATA || []).map(function (c) {
      var candidates = [];
      if (c.registrationDeadline) candidates.push({ d: c.registrationDeadline, label: "Deadline" });
      if (c.eventDate) candidates.push({ d: c.eventDate, label: "Event" });
      var future = candidates.filter(function (x) { return x.d >= today; })
        .sort(function (a, b) { return a.d < b.d ? -1 : 1; });
      var date = future.length ? future[0].d : null;
      var ageOk = !age ||
        ((c.ageMin == null || age >= c.ageMin) && (c.ageMax == null || age <= c.ageMax));
      return {
        key: "competitions:" + c.id,
        title: c.shortName || c.name,
        date: date,
        dateText: date ? future[0].label + " " + HUB.fmtDate(date) : "Date to be confirmed",
        meta: c.country || "",
        tags: (c.subjects || []).concat(c.tags || []).join(" "),
        url: "competitions/#/c/" + encodeURIComponent(c.id),
        upcoming: future.length > 0 || candidates.length === 0,
        ageOk: ageOk
      };
    });
  }

  // Events, news and announcements come from data/hub.js.
  function simpleItems(list, prefix) {
    return (list || []).map(function (x) {
      return {
        key: prefix + ":" + x.id,
        title: x.title,
        date: x.date || null,
        dateText: x.date ? HUB.fmtDate(x.date) : "Date to be confirmed",
        meta: x.meta || "",
        tags: (x.tags || []).join(" "),
        summary: x.summary || "",
        url: x.url || "#",
        upcoming: !x.date || x.date >= today,
        ageOk: true
      };
    });
  }

  var sections = [
    { key: "events", title: "Events", page: "events/", items: function () { return simpleItems(window.HUB_DATA && HUB_DATA.events, "events"); } },
    { key: "news", title: "News", page: "news/", items: function () { return simpleItems(window.HUB_DATA && HUB_DATA.news, "news"); } },
    { key: "competitions", title: "Competitions", page: "competitions/", items: competitionItems },
    { key: "announcements", title: "Announcements", page: "announcements/", items: function () { return simpleItems(window.HUB_DATA && HUB_DATA.announcements, "announcements"); } }
  ];

  function isPinned(item) { return pins.indexOf(item.key) !== -1; }

  function matches(item) {
    if (!query) return true;
    return (item.title + " " + item.meta + " " + (item.summary || "") + " " + item.tags).toLowerCase().indexOf(query) !== -1;
  }

  function byDate(a, b) {
    if (a.date && b.date) return a.date < b.date ? -1 : a.date > b.date ? 1 : a.title.localeCompare(b.title);
    if (a.date) return -1;
    if (b.date) return 1;
    return a.title.localeCompare(b.title);
  }

  function row(item) {
    var pinned = isPinned(item);
    return '<div class="tile-row">' +
      '<a class="tile-item" href="' + HUB.esc(item.url) + '">' +
        '<span class="tile-name">' + HUB.esc(item.title) + "</span>" +
        '<span class="tile-meta">' + HUB.esc([item.dateText, item.meta].filter(Boolean).join(" · ")) + "</span>" +
      "</a>" +
      '<button type="button" class="pin-btn" data-pin="' + HUB.esc(item.key) + '" aria-pressed="' + pinned + '" aria-label="' +
        (pinned ? "Unpin " : "Pin ") + HUB.esc(item.title) + '">' + (pinned ? "Pinned" : "Pin") + "</button>" +
      "</div>";
  }

  // How many rows fit in this tile. The tile height comes from the grid,
  // so it does not depend on the rows drawn inside it.
  function capacity(key) {
    var body = document.querySelector("#tile-" + key + " .tile-body");
    if (!body || window.innerWidth <= 760) return PREVIEW + 2;
    var fit = Math.floor(body.clientHeight / ROW_H);
    return fit > 0 ? fit : PREVIEW;
  }

  function tile(sec) {
    var all = sec.items();
    var pinnedAll = all.filter(isPinned);
    var pinnedShown = pinnedAll.filter(matches).sort(byDate);
    var upcoming = all.filter(function (i) {
      return i.upcoming && i.ageOk && !isPinned(i) && matches(i);
    }).sort(byDate);

    var rows = pinnedShown.concat(upcoming);
    var preview = rows.slice(0, capacity(sec.key));

    var body = preview.length
      ? preview.map(row).join("")
      : '<p class="tile-empty">' + (query ? "No matches in this section." : "Nothing upcoming yet.") + "</p>";

    var upcomingCount = all.filter(function (i) { return i.upcoming && i.ageOk; }).length;
    return '<section class="tile" id="tile-' + sec.key + '" aria-labelledby="h-' + sec.key + '">' +
      '<a class="tile-head" href="' + HUB.esc(sec.page) + '">' +
        '<h2 class="tile-title" id="h-' + sec.key + '">' + HUB.esc(sec.title) + "</h2>" +
        '<span class="cat-count">' + upcomingCount + " upcoming · " + pinnedAll.length + " pinned</span>" +
        '<span class="tile-go">Open ' + HUB.esc(sec.title) + " →</span>" +
      "</a>" +
      '<div class="tile-body">' + body + "</div>" +
      "</section>";
  }

  function render() {
    root.innerHTML = sections.map(tile).join("");
  }

  // Draw once to lay out the grid, then again with the measured row counts.
  function renderFitted() {
    render();
    render();
  }

  var resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 120);
  });

  pageSub.textContent = profile
    ? "For " + profile.school + ", age " + profile.age + ". Competitions are filtered to your age."
    : "Add your school and age on the home page to filter competitions by age.";

  root.addEventListener("click", function (event) {
    var pinBtn = event.target.closest("[data-pin]");
    if (!pinBtn) return;
    var key = pinBtn.getAttribute("data-pin");
    var at = pins.indexOf(key);
    if (at === -1) pins.push(key); else pins.splice(at, 1);
    HUB.write("hub.pins", pins);
    render();
  });

  search.addEventListener("input", function () {
    query = search.value.trim().toLowerCase();
    render();
  });

  renderFitted();
})();
