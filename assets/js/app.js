/* WC WebComp - application shell.
   Vanilla JS, no build step. Data comes from window.WC_DATA (built file)
   or data/competitions.json when served over http. */
(function () {
  "use strict";

  /* ---------- tiny helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function icon(name, cls) {
    var id = String(name || "").replace(/^i-/, "");
    return "<svg class='icon" + (cls ? " " + cls : "") + "' aria-hidden='true'><use href='#i-" + id + "'></use></svg>";
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function isNum(v) { return typeof v === "number" && isFinite(v); }

  /* ---------- constants ---------- */
  var SUBJECTS = ["mathematics", "physics", "chemistry", "biology", "computer-science", "engineering", "business-economics", "humanities", "writing-literature", "debate-public-speaking", "arts-design", "interdisciplinary"];
  var DIFFS = ["beginner", "intermediate", "advanced", "elite"];
  var FORMATS = ["online", "offline", "hybrid"];
  var DIFF_RANK = { beginner: 0, intermediate: 1, advanced: 2, elite: 3 };
  var DIFF_STYLE = {
    beginner: ["#15803d", "#dcfce7"],
    intermediate: ["#0369a1", "#e0f2fe"],
    advanced: ["#b45309", "#fef3c7"],
    elite: ["#6d28d9", "#ede9fe"]
  };
  var SUBJECT_COLOR = {
    "mathematics": "#6366f1",
    "physics": "#0ea5e9",
    "chemistry": "#f59e0b",
    "biology": "#10b981",
    "computer-science": "#8b5cf6",
    "engineering": "#64748b",
    "business-economics": "#14b8a6",
    "humanities": "#d946ef",
    "writing-literature": "#ef4444",
    "debate-public-speaking": "#f97316",
    "arts-design": "#ec4899",
    "interdisciplinary": "#84cc16"
  };
  var ALIASES = {
    "mathematics": ["math", "maths"],
    "physics": ["phys"],
    "chemistry": ["chem"],
    "biology": ["bio", "medicine"],
    "computer-science": ["cs", "coding", "programming", "informatics", "ai"],
    "engineering": ["robot", "robotics", "stem", "maker"],
    "business-economics": ["econ", "business", "finance", "entrepreneur"],
    "humanities": ["history", "philosophy", "geography", "politics"],
    "writing-literature": ["writing", "essay", "literature", "poetry"],
    "debate-public-speaking": ["debate", "speaking", "mun", "model"],
    "arts-design": ["art", "design", "music", "photography", "film"],
    "interdisciplinary": ["science", "research", "project"]
  };
  var PAGE_SIZE = 24;

  /* ---------- storage ---------- */
  function lsRead(key, fallback) {
    try {
      var raw = window.localStorage.getItem("wc." + key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function lsWrite(key, value) {
    try { window.localStorage.setItem("wc." + key, JSON.stringify(value)); } catch (e) {}
  }

  /* ---------- state ---------- */
  var state = {
    data: [],
    byId: Object.create(null),
    ready: false,
    error: null,
    lang: "en",
    theme: "light",
    route: { name: "browse" },
    q: "",
    sort: "deadline",
    filters: { subjects: [], difficulty: [], format: [], team: "", worldwide: false, free: false, gradeSystem: "age", gradeValue: "" },
    shown: PAGE_SIZE,
    saved: [],
    compare: [],
    cal: { y: 0, m: 0, sel: null, inited: false },
    toastTimer: 0
  };

  function t(key, vars) { return window.WC.t(state.lang, key, vars); }
  function locale() { return window.WC.locale(state.lang); }

  /* ---------- dates ---------- */
  function todayDate() {
    var d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function parseISO(iso) {
    if (!iso) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return null;
    return d;
  }
  function toISO(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }
  function fmtDate(iso) {
    var d = parseISO(iso);
    if (!d) return "";
    try {
      return new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", year: "numeric" }).format(d);
    } catch (e) { return toISO(d); }
  }
  function fmtNum(n) {
    try { return new Intl.NumberFormat(locale()).format(n); } catch (e) { return String(n); }
  }
  function money(c) {
    if (c.fee === 0) return t("fee.free");
    if (c.fee === null || c.fee === undefined || c.fee === "") return t("fee.unknown");
    var n;
    try { n = new Intl.NumberFormat(locale(), { maximumFractionDigits: 0 }).format(c.fee); } catch (e) { n = String(c.fee); }
    return (c.feeCurrency ? c.feeCurrency + " " : "") + n;
  }

  /* ---------- deadline ---------- */
  function deadlineInfo(c) {
    var d = parseISO(c.registrationDeadline);
    if (!d) return { key: "tba", days: null, iso: null };
    var days = daysBetween(todayDate(), d);
    var key = days < 0 ? "closed" : (days <= 21 ? "soon" : "open");
    return { key: key, days: days, iso: c.registrationDeadline };
  }
  function deadlineMain(c) {
    var i = deadlineInfo(c);
    return i.iso ? fmtDate(i.iso) : t("status.tba");
  }
  function deadlineSub(c) {
    var i = deadlineInfo(c);
    if (!i.iso) return "";
    if (i.key === "closed") return t("status.closed");
    if (i.days === 0) return t("status.today");
    if (i.days === 1) return t("status.tomorrow");
    return t("status.inDays", { n: i.days });
  }
  function agesText(c) {
    if (c.ageMin == null && c.ageMax == null) return t("card.agesAll");
    var min = c.ageMin == null ? 11 : c.ageMin;
    var max = c.ageMax == null ? 19 : c.ageMax;
    return t("card.ages", { min: min, max: max });
  }
  function teamText(c) {
    var base = c.team === "team" ? t("team.team") : t("team.individual");
    return c.teamSize ? base + " \u00b7 " + c.teamSize : base;
  }

  /* ---------- data ---------- */
  function normalize(raw) {
    var out = [];
    var seen = Object.create(null);
    (raw || []).forEach(function (c) {
      if (!c || typeof c !== "object") return;
      var id = c.id ? String(c.id) : "";
      if (!id || !c.name || seen[id]) return;
      seen[id] = 1;
      var item = {
        id: id,
        name: String(c.name),
        shortName: c.shortName || "",
        organiser: c.organiser || "",
        country: c.country || "",
        url: c.url || "",
        sourceUrl: c.sourceUrl || "",
        description: c.description || "",
        subjects: (Array.isArray(c.subjects) ? c.subjects : []).filter(function (s) { return SUBJECTS.indexOf(s) >= 0; }),
        difficulty: DIFFS.indexOf(c.difficulty) >= 0 ? c.difficulty : "intermediate",
        format: FORMATS.indexOf(c.format) >= 0 ? c.format : "online",
        team: c.team === "team" ? "team" : "individual",
        teamSize: c.teamSize || "",
        ageMin: isNum(c.ageMin) ? c.ageMin : (c.ageMin === null || c.ageMin === undefined || c.ageMin === "" ? null : Number(c.ageMin) || null),
        ageMax: isNum(c.ageMax) ? c.ageMax : (c.ageMax === null || c.ageMax === undefined || c.ageMax === "" ? null : Number(c.ageMax) || null),
        region: c.region === "restricted" ? "restricted" : "worldwide",
        regionNote: c.regionNote || "",
        fee: isNum(c.fee) ? c.fee : null,
        feeCurrency: c.feeCurrency || "",
        feeNote: c.feeNote || "",
        prizes: c.prizes || "",
        registrationDeadline: parseISO(c.registrationDeadline) ? c.registrationDeadline : null,
        registrationNote: c.registrationNote || "",
        eventDate: parseISO(c.eventDate) ? c.eventDate : null,
        resultsDate: parseISO(c.resultsDate) ? c.resultsDate : null,
        rounds: c.rounds || "",
        syllabus: c.syllabus || "",
        pastPapers: (Array.isArray(c.pastPapers) ? c.pastPapers : []).filter(function (p) { return p && p.url; }).slice(0, 3).map(function (p) {
          return { label: p.label || p.url, url: p.url };
        }),
        prepHours: isNum(c.prepHours) ? c.prepHours : null,
        verified: parseISO(c.verified) ? c.verified : "",
        tags: (Array.isArray(c.tags) ? c.tags : []).map(String)
      };
      if (!item.subjects.length) item.subjects = ["interdisciplinary"];
      out.push(item);
    });
    return out;
  }

  function loadData() {
    return new Promise(function (resolve, reject) {
      if (window.WC_DATA && window.WC_DATA.length) { resolve(window.WC_DATA); return; }
      if (!window.fetch) { reject(new Error("fetch unavailable")); return; }
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; reject(new Error("timeout")); } }, 9000);
      window.fetch("data/competitions.json", { cache: "no-store" }).then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      }).then(function (json) {
        if (done) return;
        done = true; clearTimeout(timer); resolve(json);
      }).catch(function (err) {
        if (done) return;
        done = true; clearTimeout(timer); reject(err);
      });
    });
  }

  /* ---------- search / filter / sort ---------- */
  function haystack(c) {
    if (c._hay && c._hayLang === state.lang) return c._hay;
    var parts = [c.name, c.shortName, c.organiser, c.country, c.description, c.teamSize, c.regionNote, c.syllabus, c.rounds, c.prizes].concat(c.tags);
    c.subjects.forEach(function (s) {
      parts.push(s, t("subject." + s));
      var al = ALIASES[s] || [];
      for (var i = 0; i < al.length; i++) parts.push(al[i]);
    });
    parts.push(t("diff." + c.difficulty), t("fmt." + c.format), t("region." + c.region), t("fee." + (c.fee === 0 ? "free" : "paid")), c.feeCurrency, String(c.fee));
    c._hay = parts.join(" \u00b7 ").toLowerCase();
    c._hayLang = state.lang;
    return c._hay;
  }

  function activeFilterCount() {
    var f = state.filters, n = 0;
    if (f.subjects.length) n += 1;
    if (f.difficulty.length) n += 1;
    if (f.format.length) n += 1;
    if (f.team) n += 1;
    if (f.worldwide) n += 1;
    if (f.free) n += 1;
    if (f.gradeValue) n += 1;
    return n;
  }

  function gradeRange() {
    var f = state.filters;
    if (!f.gradeValue) return null;
    if (f.gradeSystem === "age") {
      var p = f.gradeValue.split("-");
      return [parseInt(p[0], 10), parseInt(p[1], 10)];
    }
    if (f.gradeSystem === "us") { var n = parseInt(f.gradeValue, 10); return [n + 5, n + 5]; }
    if (f.gradeSystem === "uk") { var y = parseInt(f.gradeValue, 10); return [y + 4, y + 4]; }
    var age = f.gradeValue === "L6" ? 18 : f.gradeValue === "U6" ? 19 : 12 + parseInt(f.gradeValue, 10);
    return [age, age];
  }

  function filterList() {
    var f = state.filters;
    var q = state.q.trim().toLowerCase();
    var grade = gradeRange();
    var list = state.data.filter(function (c) {
      if (f.subjects.length) {
        var hit = false;
        for (var i = 0; i < c.subjects.length; i++) if (f.subjects.indexOf(c.subjects[i]) >= 0) { hit = true; break; }
        if (!hit) return false;
      }
      if (f.difficulty.length && f.difficulty.indexOf(c.difficulty) < 0) return false;
      if (f.format.length && f.format.indexOf(c.format) < 0) return false;
      if (f.team && c.team !== f.team) return false;
      if (f.worldwide && c.region !== "worldwide") return false;
      if (f.free && c.fee !== 0) return false;
      if (grade) {
        var a = c.ageMin == null ? 11 : c.ageMin;
        var b = c.ageMax == null ? 19 : c.ageMax;
        if (a > grade[1] || b < grade[0]) return false;
      }
      if (q) {
        var hay = haystack(c);
        var tokens = q.split(/\s+/);
        for (var k = 0; k < tokens.length; k++) {
          if (tokens[k] && hay.indexOf(tokens[k]) < 0) return false;
        }
      }
      return true;
    });
    return sortList(list);
  }

  function sortList(list) {
    var arr = list.slice();
    var mode = state.sort;
    arr.sort(function (a, b) {
      var ca = deadlineInfo(a).key === "closed" ? 1 : 0;
      var cb = deadlineInfo(b).key === "closed" ? 1 : 0;
      if (ca !== cb) return ca - cb;
      var da = parseISO(a.registrationDeadline);
      var db = parseISO(b.registrationDeadline);
      if (mode === "deadline" || mode === "deadlineLate") {
        if (!da && db) return 1;
        if (da && !db) return -1;
        if (da && db) {
          var diff = da - db;
          if (diff) return mode === "deadline" ? diff : -diff;
        }
      } else if (mode === "name") {
        var rn = a.name.localeCompare(b.name, locale());
        if (rn) return rn;
      } else if (mode === "difficulty") {
        var rd = (DIFF_RANK[a.difficulty] || 0) - (DIFF_RANK[b.difficulty] || 0);
        if (rd) return rd;
      } else if (mode === "verified") {
        if (a.verified !== b.verified) return a.verified < b.verified ? 1 : -1;
      }
      return a.name.localeCompare(b.name, locale());
    });
    return arr;
  }

  /* ---------- shared html ---------- */
  function countLabel(n, total) {
    var base = n === 1 ? t("results.one") : t("results.count", { n: fmtNum(n) });
    if (total && total > state.shown) base += " \u00b7 " + t("results.showing", { shown: fmtNum(state.shown), total: fmtNum(total) });
    return base;
  }

  function cardHTML(c) {
    var st = deadlineInfo(c);
    var col = SUBJECT_COLOR[c.subjects[0]] || "#4f46e5";
    var diff = DIFF_STYLE[c.difficulty] || DIFF_STYLE.intermediate;
    var saved = state.saved.indexOf(c.id) >= 0;
    var cmp = state.compare.indexOf(c.id) >= 0;
    var h = [];
    h.push("<article class='card" + (st.key === "closed" ? " is-closed" : "") + "' data-act='open' data-id='" + esc(c.id) + "' tabindex='0' role='link' aria-label='" + esc(c.name) + "' style='--s-color:" + col + ";--s-soft:" + col + "1f'>");
    h.push("<div class='card-top'>");
    h.push("<span class='card-dot' aria-hidden='true'></span>");
    h.push("<div class='card-heading'><h3 class='card-title'>" + esc(c.name) + "</h3><p class='card-org'>" + esc(c.organiser) + "</p></div>");
    h.push("<button type='button' class='card-save" + (saved ? " is-saved" : "") + "' data-act='save' data-id='" + esc(c.id) + "' aria-pressed='" + (saved ? "true" : "false") + "' aria-label='" + esc(t(saved ? "card.saved" : "card.save")) + "' title='" + esc(t("card.save")) + "'>" + icon("i-bookmark") + "</button>");
    h.push("</div>");
    h.push("<div class='card-badges'>");
    c.subjects.slice(0, 2).forEach(function (s) {
      h.push("<span class='badge badge-subj'>" + esc(t("subject." + s)) + "</span>");
    });
    h.push("<span class='badge badge-diff' style='--diff:" + diff[0] + ";--diff-soft:" + diff[1] + "'>" + esc(t("diff." + c.difficulty)) + "</span>");
    h.push("<span class='badge'>" + esc(t("fmt." + c.format)) + "</span>");
    if (c.region === "restricted") h.push("<span class='badge' title='" + esc(c.regionNote) + "'>" + esc(t("region.restricted")) + "</span>");
    h.push("</div>");
    h.push("<p class='card-desc'>" + esc(c.description) + "</p>");
    h.push("<div class='card-foot'>");
    h.push("<div class='deadline'><span class='status-dot " + st.key + "'></span><div><div class='deadline-main'>" + esc(deadlineMain(c)) + "</div>" + (st.iso ? "<div class='deadline-sub'>" + esc(deadlineSub(c)) + "</div>" : "") + "</div></div>");
    h.push("<button type='button' class='card-cmp" + (cmp ? " is-on" : "") + "' data-act='compare' data-id='" + esc(c.id) + "' aria-pressed='" + (cmp ? "true" : "false") + "' aria-label='" + esc(t(cmp ? "detail.addedCompare" : "card.compare")) + "' title='" + esc(t("card.compare")) + "'>" + icon("i-columns") + "</button>");
    h.push("</div>");
    h.push("</article>");
    return h.join("");
  }

  function emptyHTML(title, text, actionLabel, action) {
    var h = [];
    h.push("<div class='empty'>");
    h.push(icon("i-search", "empty-icon"));
    h.push("<div class='empty-title'>" + esc(title) + "</div>");
    if (text) h.push("<p>" + esc(text) + "</p>");
    if (actionLabel && action) h.push("<button type='button' class='btn' data-act='" + action + "'>" + esc(actionLabel) + "</button>");
    h.push("</div>");
    return h.join("");
  }

  function pageHead(title, sub) {
    return "<div class='wrap'><div class='page-head'><h1 class='page-title'>" + esc(title) + "</h1>" + (sub ? "<p class='page-sub'>" + esc(sub) + "</p>" : "") + "</div></div>";
  }

  /* ---------- browse ---------- */
  function heroHTML() {
    var total = state.data.length;
    var open = 0;
    state.data.forEach(function (c) { var k = deadlineInfo(c).key; if (k === "open" || k === "soon") open += 1; });
    var h = [];
    h.push("<section class='hero'><div class='wrap hero-inner'>");
    h.push("<h1 class='hero-title'>" + esc(t("hero.t1")) + " <em>" + esc(t("hero.t2")) + "</em></h1>");
    h.push("<p class='hero-sub'>" + esc(t("hero.sub")) + "</p>");
    h.push("<div class='hero-search'><div class='search-box'>");
    h.push(icon("i-search"));
    h.push("<input id='q' class='search-input' type='search' autocomplete='off' spellcheck='false' placeholder='" + esc(t("hero.searchPlaceholder")) + "' aria-label='" + esc(t("hero.searchPlaceholder")) + "' value='" + esc(state.q) + "'>");
    h.push("<span class='search-kbd'><kbd>/</kbd></span>");
    h.push("</div></div>");
    h.push("<div class='hero-meta'>");
    h.push("<span class='hero-chip'><b>" + fmtNum(total) + "</b> " + esc(t("hero.statTotal")) + "</span>");
    h.push("<span class='hero-chip'><b>" + fmtNum(open) + "</b> " + esc(t("hero.statOpen")) + "</span>");
    h.push("<span class='hero-chip'><b>" + SUBJECTS.length + "</b> " + esc(t("hero.statSubjects")) + "</span>");
    h.push("</div></div></section>");
    return h.join("");
  }

  function opt(value, label, selected) {
    return "<option value='" + esc(value) + "'" + (selected ? " selected" : "") + ">" + esc(label) + "</option>";
  }

  function gradeOptions() {
    var f = state.filters;
    var h = [opt("", t("grade.any"), f.gradeValue === "")];
    if (f.gradeSystem === "age") {
      [["11-13", "11", "13"], ["14-16", "14", "16"], ["17-19", "17", "19"]].forEach(function (b) {
        h.push(opt(b[0], t("grade.ageBand", { a: b[1], b: b[2] }), f.gradeValue === b[0]));
      });
    } else if (f.gradeSystem === "us") {
      for (var n = 6; n <= 12; n++) h.push(opt(String(n), t("grade.usValue", { n: n }), f.gradeValue === String(n)));
    } else if (f.gradeSystem === "uk") {
      for (var y = 7; y <= 13; y++) h.push(opt(String(y), t("grade.ukValue", { n: y }), f.gradeValue === String(y)));
    } else {
      for (var m = 1; m <= 5; m++) h.push(opt(String(m), t("grade.myValue", { n: m }), f.gradeValue === String(m)));
      h.push(opt("L6", t("grade.lower6"), f.gradeValue === "L6"));
      h.push(opt("U6", t("grade.upper6"), f.gradeValue === "U6"));
    }
    return h.join("");
  }

  function sortOptions() {
    return [
      ["deadline", "sort.deadline"],
      ["deadlineLate", "sort.deadlineLate"],
      ["name", "sort.name"],
      ["difficulty", "sort.difficulty"],
      ["verified", "sort.verified"]
    ].map(function (o) { return opt(o[0], t(o[1]), state.sort === o[0]); }).join("");
  }

  function chipsHTML(group, values, labelFn) {
    var f = state.filters;
    return values.map(function (v) {
      var on = group === "team" ? f.team === v : f[group].indexOf(v) >= 0;
      return "<button type='button' class='chip" + (on ? " active" : "") + "' data-act='chip' data-group='" + group + "' data-value='" + esc(v) + "' aria-pressed='" + (on ? "true" : "false") + "'>" + esc(labelFn(v)) + "</button>";
    }).join("");
  }

  function filtersHTML() {
    var f = state.filters;
    var h = [];
    h.push("<aside class='filters' id='filters' aria-label='" + esc(t("filters.title")) + "'>");
    h.push("<div class='filters-head'><h2 class='filters-title'>" + esc(t("filters.title")) + "</h2>");
    h.push("<button type='button' class='icon-btn filters-close' data-act='close-filters' aria-label='" + esc(t("filters.close")) + "'>" + icon("i-close") + "</button></div>");

    h.push("<div class='filter-group'><div class='filter-title'>" + esc(t("filters.subject")) + "</div><div class='chips'>");
    h.push(chipsHTML("subjects", SUBJECTS, function (s) { return t("subject." + s); }));
    h.push("</div></div>");

    h.push("<div class='filter-group'><div class='filter-title'>" + esc(t("filters.difficulty")) + "</div><div class='chips'>");
    h.push(chipsHTML("difficulty", DIFFS, function (d) { return t("diff." + d); }));
    h.push("</div></div>");

    h.push("<div class='filter-group'><div class='filter-title'>" + esc(t("filters.age")) + "</div>");
    h.push("<div class='tabs' role='tablist'>");
    [["age", "grade.age"], ["us", "grade.us"], ["uk", "grade.uk"], ["my", "grade.my"]].forEach(function (s) {
      var on = f.gradeSystem === s[0];
      h.push("<button type='button' class='tab" + (on ? " active" : "") + "' data-act='grade-system' data-value='" + s[0] + "' aria-pressed='" + (on ? "true" : "false") + "'>" + esc(t(s[1])) + "</button>");
    });
    h.push("</div>");
    h.push("<select id='grade-select' class='select' aria-label='" + esc(t("filters.age")) + "'>" + gradeOptions() + "</select>");
    h.push("</div>");

    h.push("<details class='filter-more'" + (state.moreOpen || f.format.length || f.team || f.worldwide || f.free ? " open" : "") + "><summary>" + esc(t("filters.more")) + "</summary>");
    h.push("<div class='filter-group'><div class='filter-title'>" + esc(t("filters.format")) + "</div><div class='chips'>");
    h.push(chipsHTML("format", FORMATS, function (v) { return t("fmt." + v); }));
    h.push("</div></div>");
    h.push("<div class='filter-group'><div class='filter-title'>" + esc(t("filters.team")) + "</div><div class='chips'>");
    h.push(chipsHTML("team", ["", "individual", "team"], function (v) { return v === "" ? t("common.any") : t("team." + v); }));
    h.push("</div></div>");
    h.push("<div class='filter-row'>" + esc(t("filters.worldwide")) + "<label class='switch'><input type='checkbox' data-key='worldwide'" + (f.worldwide ? " checked" : "") + " aria-label='" + esc(t("filters.worldwide")) + "'><span></span></label></div>");
    h.push("<div class='filter-row'>" + esc(t("filters.free")) + "<label class='switch'><input type='checkbox' data-key='free'" + (f.free ? " checked" : "") + " aria-label='" + esc(t("filters.free")) + "'><span></span></label></div>");
    h.push("</details>");

    h.push("<div class='filters-actions'><button type='button' class='btn btn-sm' data-act='clear-filters'>" + esc(t("filters.clear")) + "</button></div>");
    h.push("</aside>");
    return h.join("");
  }

  function resultsHTML(list) {
    if (!list.length) {
      return emptyHTML(t("results.none"), t("results.noneHint"), t("results.clear"), "clear-filters");
    }
    var shown = list.slice(0, state.shown);
    var h = ["<div class='results-grid'>"];
    shown.forEach(function (c) { h.push(cardHTML(c)); });
    h.push("</div>");
    if (list.length > state.shown) {
      h.push("<button type='button' class='btn load-more' data-act='load-more'>" + esc(t("results.loadMore")) + "</button>");
    }
    return h.join("");
  }

  function browseHTML() {
    var list = filterList();
    var n = activeFilterCount();
    var h = [heroHTML()];
    h.push("<div class='wrap browse'><div class='layout'>");
    h.push(filtersHTML());
    h.push("<section class='results'>");
    h.push("<div class='results-head'><p class='results-count' id='results-count' aria-live='polite'>" + esc(countLabel(list.length, list.length)) + "</p>");
    h.push("<div class='toolbar'>");
    h.push("<button type='button' class='btn btn-sm filter-toggle' data-act='open-filters'>" + icon("i-filter") + esc(t("filters.title")) + (n ? "<span class='filter-badge'>" + n + "</span>" : "") + "</button>");
    h.push("<label class='sr-only' for='sort'>" + esc(t("sort.label")) + "</label>");
    h.push("<select id='sort' class='select'>" + sortOptions() + "</select>");
    h.push("</div></div>");
    h.push("<div id='results-area'>" + resultsHTML(list) + "</div>");
    h.push("</section></div></div>");
    return h.join("");
  }

  function refreshResults() {
    var area = document.getElementById("results-area");
    if (!area) return;
    var list = filterList();
    area.innerHTML = resultsHTML(list);
    var count = document.getElementById("results-count");
    if (count) count.innerHTML = esc(countLabel(list.length, list.length));
    updateSaveUI();
    updateCompareUI();
    updateFilterToggle();
  }

  function updateFilterToggle() {
    var btn = $(".filter-toggle");
    if (!btn) return;
    var n = activeFilterCount();
    btn.innerHTML = icon("i-filter") + esc(t("filters.title")) + (n ? "<span class='filter-badge'>" + n + "</span>" : "");
  }

  function refreshFilters() {
    var f = state.filters;
    $$("[data-act='chip']").forEach(function (btn) {
      var group = btn.getAttribute("data-group");
      var value = btn.getAttribute("data-value");
      var on = group === "team" ? f.team === value : f[group].indexOf(value) >= 0;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $$("[data-act='grade-system']").forEach(function (btn) {
      var on = btn.getAttribute("data-value") === f.gradeSystem;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var sel = document.getElementById("grade-select");
    if (sel) sel.innerHTML = gradeOptions();
    refreshResults();
  }

  /* ---------- detail ---------- */
  function factHTML(label, value, muted) {
    return "<div class='fact'><div class='fact-label'>" + esc(label) + "</div><div class='fact-value" + (muted ? " muted" : "") + "'>" + value + "</div></div>";
  }

  function detailHTML(c) {
    if (!c) return notFoundHTML();
    var st = deadlineInfo(c);
    var col = SUBJECT_COLOR[c.subjects[0]] || "#4f46e5";
    var diff = DIFF_STYLE[c.difficulty] || DIFF_STYLE.intermediate;
    var saved = state.saved.indexOf(c.id) >= 0;
    var cmp = state.compare.indexOf(c.id) >= 0;
    var h = [];
    h.push("<div class='wrap detail' style='--s-color:" + col + "'>");
    h.push("<a class='back-link' href='#/'>" + icon("i-arrow-left") + esc(t("detail.back")) + "</a>");
    h.push("<div class='detail-head'><div class='detail-title-wrap'>");
    h.push("<h1 class='detail-title'>" + esc(c.name) + "</h1>");
    h.push("<p class='detail-org'>" + esc(c.organiser) + (c.country ? " \u00b7 " + esc(c.country) : "") + "</p>");
    h.push("<div class='detail-badges'>");
    c.subjects.forEach(function (s) {
      h.push("<span class='badge badge-subj' style='--s-color:" + (SUBJECT_COLOR[s] || col) + ";--s-soft:" + (SUBJECT_COLOR[s] || col) + "1f'>" + esc(t("subject." + s)) + "</span>");
    });
    h.push("<span class='badge badge-diff' style='--diff:" + diff[0] + ";--diff-soft:" + diff[1] + "'>" + esc(t("diff." + c.difficulty)) + "</span>");
    h.push("<span class='badge'>" + esc(t("fmt." + c.format)) + "</span>");
    h.push("<span class='badge'>" + esc(agesText(c)) + "</span>");
    if (c.region === "restricted") h.push("<span class='badge'>" + esc(t("region.restricted")) + "</span>");
    h.push("</div></div>");
    h.push("<div class='detail-actions'>");
    h.push("<button type='button' id='detail-save' class='btn" + (saved ? " is-saved" : "") + "' data-act='save' data-id='" + esc(c.id) + "' aria-pressed='" + (saved ? "true" : "false") + "'>" + icon("i-bookmark") + "<span id='detail-save-label'>" + esc(t(saved ? "detail.saved" : "detail.save")) + "</span></button>");
    h.push("<button type='button' id='detail-compare' class='btn" + (cmp ? " active" : "") + "' data-act='compare' data-id='" + esc(c.id) + "' aria-pressed='" + (cmp ? "true" : "false") + "'>" + icon("i-columns") + "<span id='detail-compare-label'>" + esc(t(cmp ? "detail.addedCompare" : "detail.addCompare")) + "</span></button>");
    if (c.url) h.push("<a class='btn btn-primary' href='" + esc(c.url) + "' target='_blank' rel='noopener'>" + esc(t("detail.official")) + icon("i-external") + "</a>");
    h.push("</div></div>");

    h.push("<div class='detail-body'><div class='detail-main'>");
    h.push("<section><h2 class='detail-section-title'>" + esc(t("detail.about")) + "</h2><p class='prose'>" + esc(c.description) + "</p></section>");

    var elig = [];
    elig.push(t("detail.age") + ": " + agesText(c));
    elig.push(t("detail.entry") + ": " + teamText(c));
    if (c.region === "restricted" && c.regionNote) elig.push(t("detail.regionNote") + ": " + c.regionNote);
    h.push("<section><h2 class='detail-section-title'>" + esc(t("detail.eligibility")) + "</h2><ul class='detail-list prose'>");
    elig.forEach(function (line) { h.push("<li>" + esc(line) + "</li>"); });
    h.push("</ul></section>");

    if (c.rounds || c.syllabus || c.format) {
      h.push("<section><h2 class='detail-section-title'>" + esc(t("detail.rounds")) + "</h2>");
      if (c.format) h.push("<p class='prose'>" + esc(t("detail.format")) + ": " + esc(t("fmt." + c.format)) + "</p>");
      if (c.rounds) h.push("<p class='prose'>" + esc(c.rounds) + "</p>");
      if (c.syllabus) h.push("<p class='prose'><strong>" + esc(t("detail.syllabus")) + ":</strong> " + esc(c.syllabus) + "</p>");
      h.push("</section>");
    }

    if (c.prizes) {
      h.push("<section><h2 class='detail-section-title'>" + esc(t("detail.prizes")) + "</h2><p class='prose'>" + esc(c.prizes) + "</p></section>");
    }

    h.push("<section><h2 class='detail-section-title'>" + esc(t("detail.dates")) + "</h2><dl class='date-rows'>");
    h.push("<div class='date-row'><dt>" + esc(t("detail.regDeadline")) + "</dt><dd>" + esc(st.iso ? fmtDate(st.iso) : t("status.tba")) + "</dd></div>");
    if (c.eventDate) h.push("<div class='date-row'><dt>" + esc(t("detail.eventDate")) + "</dt><dd>" + esc(fmtDate(c.eventDate)) + "</dd></div>");
    if (c.resultsDate) h.push("<div class='date-row'><dt>" + esc(t("detail.resultsDate")) + "</dt><dd>" + esc(fmtDate(c.resultsDate)) + "</dd></div>");
    h.push("</dl>");
    if (c.registrationNote) h.push("<p class='prose' style='margin-top:10px'>" + esc(c.registrationNote) + "</p>");
    h.push("</section>");

    if (c.pastPapers.length) {
      h.push("<section><h2 class='detail-section-title'>" + esc(t("detail.pastPapers")) + "</h2><div class='link-list'>");
      c.pastPapers.forEach(function (p) {
        h.push("<a class='link-item' href='" + esc(p.url) + "' target='_blank' rel='noopener'>" + icon("i-external") + "<span>" + esc(p.label) + "</span></a>");
      });
      h.push("</div></section>");
    }

    var related = state.data.filter(function (x) {
      if (x.id === c.id) return false;
      for (var i = 0; i < x.subjects.length; i++) if (c.subjects.indexOf(x.subjects[i]) >= 0) return true;
      return false;
    }).slice(0, 6);
    related = sortList(related).slice(0, 3);
    if (related.length) {
      h.push("<section><h2 class='detail-section-title'>" + esc(t("detail.related")) + "</h2><div class='related-grid'>");
      related.forEach(function (x) {
        h.push("<a class='mini-card' href='#/c/" + esc(x.id) + "'><div class='mini-title'>" + esc(x.name) + "</div><div class='mini-meta'>" + esc(t("subject." + x.subjects[0])) + " \u00b7 " + esc(deadlineMain(x)) + "</div></a>");
      });
      h.push("</div></section>");
    }

    h.push("<p class='detail-report'>" + esc(t("detail.report")) + "</p>");
    h.push("</div><aside class='facts-card'>");

    h.push(factHTML(t("detail.regDeadline"), "<span class='status-dot " + st.key + "' style='display:inline-block;margin-right:6px'></span>" + esc(deadlineMain(c)) + (st.iso ? " \u00b7 " + esc(deadlineSub(c)) : "")));
    h.push(factHTML(t("detail.fee"), esc(money(c)) + (c.feeNote ? "<span style='display:block;font-weight:400;color:var(--muted);font-size:12px;margin-top:2px'>" + esc(c.feeNote) + "</span>" : "")));
    h.push(factHTML(t("detail.age"), esc(agesText(c))));
    h.push(factHTML(t("detail.entry"), esc(teamText(c))));
    h.push(factHTML(t("detail.format"), esc(t("fmt." + c.format))));
    if (c.prepHours != null) h.push(factHTML(t("detail.prep"), esc(t("detail.prepHours", { n: c.prepHours }))));
    h.push(factHTML(t("detail.organiser"), esc(c.organiser)));
    if (c.country) h.push(factHTML(t("detail.country"), esc(c.country)));
    h.push(factHTML(t("compare.region"), c.region === "worldwide" ? esc(t("region.worldwide")) : esc(t("region.restricted")) + (c.regionNote ? "<span style='display:block;font-weight:400;color:var(--muted);font-size:12px;margin-top:2px'>" + esc(c.regionNote) + "</span>" : "")));
    if (c.verified) h.push("<div class='verified-note'>" + icon("i-check-circle") + "<span>" + esc(t("detail.verified", { date: fmtDate(c.verified) })) + "</span></div>");
    if (c.url) h.push("<div class='fact'><a class='link-item' href='" + esc(c.url) + "' target='_blank' rel='noopener'>" + icon("i-external") + "<span>" + esc(t("detail.official")) + "</span></a></div>");
    if (c.sourceUrl) h.push("<div class='fact'><a class='link-item' href='" + esc(c.sourceUrl) + "' target='_blank' rel='noopener'>" + icon("i-check-circle") + "<span>" + esc(t("detail.source")) + "</span></a></div>");
    h.push("</aside></div></div>");
    return h.join("");
  }

  /* ---------- calendar ---------- */
  function initCal() {
    var now = new Date();
    state.cal.y = now.getFullYear();
    state.cal.m = now.getMonth();
    state.cal.sel = null;
    state.cal.inited = true;
  }

  function eventsByDate() {
    var map = Object.create(null);
    state.data.forEach(function (c) {
      if (!c.registrationDeadline) return;
      var key = c.registrationDeadline;
      if (!map[key]) map[key] = [];
      map[key].push(c);
    });
    return map;
  }

  function eventRow(c, showDate) {
    var col = SUBJECT_COLOR[c.subjects[0]] || "#4f46e5";
    var st = deadlineInfo(c);
    return "<a class='event-row' href='#/c/" + esc(c.id) + "'>" +
      (showDate ? "<span class='event-date'>" + esc(fmtDate(c.registrationDeadline)) + "</span>" : "") +
      "<span class='status-dot " + st.key + "' style='--s-color:" + col + "'></span>" +
      "<span class='event-name'>" + esc(c.name) + "</span></a>";
  }

  function calendarHTML() {
    if (!state.cal.inited) initCal();
    var y = state.cal.y, m = state.cal.m;
    var map = eventsByDate();
    var first = new Date(y, m, 1);
    var startCol = (first.getDay() + 6) % 7;
    var dim = new Date(y, m + 1, 0).getDate();
    var prevDim = new Date(y, m, 0).getDate();
    var rows = Math.ceil((startCol + dim) / 7);
    var todayISO = toISO(todayDate());
    var monthTitle;
    try {
      monthTitle = new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric" }).format(first);
    } catch (e) { monthTitle = (m + 1) + "/" + y; }

    var h = [];
    h.push(pageHead(t("calendar.title"), t("calendar.subtitle")));
    h.push("<div class='wrap page-body'><div class='calendar-wrap'>");
    h.push("<div class='cal-head'><div class='cal-title'>" + esc(monthTitle) + "</div><div class='cal-nav'>");
    h.push("<button type='button' class='btn btn-sm' data-act='cal-today'>" + esc(t("calendar.today")) + "</button>");
    h.push("<button type='button' class='icon-btn' data-act='cal-prev' aria-label='" + esc(t("calendar.prev")) + "' title='" + esc(t("calendar.prev")) + "'>" + icon("i-chevron-left") + "</button>");
    h.push("<button type='button' class='icon-btn' data-act='cal-next' aria-label='" + esc(t("calendar.next")) + "' title='" + esc(t("calendar.next")) + "'>" + icon("i-chevron-right") + "</button>");
    h.push("</div></div>");
    h.push("<div class='cal-grid' role='grid'>");
    var monday = new Date(2024, 0, 1);
    for (var w = 0; w < 7; w++) {
      var dn;
      try { dn = new Intl.DateTimeFormat(locale(), { weekday: "short" }).format(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + w)); }
      catch (e) { dn = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][w]; }
      h.push("<div class='cal-dow'>" + esc(dn) + "</div>");
    }
    for (var i = 0; i < rows * 7; i++) {
      var dayNum = i - startCol + 1;
      var cellY = y, cellM = m, cellD = dayNum, out = false, iso = "";
      if (dayNum < 1) { out = true; cellM = m - 1; cellD = prevDim + dayNum; }
      else if (dayNum > dim) { out = true; cellM = m + 1; cellD = dayNum - dim; }
      var cellDate = new Date(cellY, cellM, cellD);
      iso = toISO(cellDate);
      if (out) {
        h.push("<span class='cal-day out'><span class='dnum'>" + cellD + "</span></span>");
        continue;
      }
      var events = map[iso] || [];
      var cls = "cal-day" + (iso === todayISO ? " today" : "") + (iso === state.cal.sel ? " selected" : "") + (events.length ? " has-events" : "");
      h.push("<button type='button' class='" + cls + "' data-act='cal-day' data-date='" + iso + "' aria-label='" + esc(fmtDate(iso) + (events.length ? ", " + events.length : "")) + "'>");
      h.push("<span class='dnum'>" + cellD + "</span>");
      if (events.length) {
        h.push("<span class='cal-dots'>");
        events.slice(0, 3).forEach(function (ev) {
          h.push("<span class='cal-dot' style='--s-color:" + (SUBJECT_COLOR[ev.subjects[0]] || "#4f46e5") + "'></span>");
        });
        if (events.length > 3) h.push("<span class='cal-more'>+" + (events.length - 3) + "</span>");
        h.push("</span>");
      }
      h.push("</button>");
    }
    h.push("</div>");

    var monthEvents = [];
    for (var d = 1; d <= dim; d++) {
      var key = y + "-" + pad2(m + 1) + "-" + pad2(d);
      if (map[key]) Array.prototype.push.apply(monthEvents, map[key].map(function (c) { return { c: c, d: key }; }));
    }
    monthEvents.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });

    h.push("<div class='cal-events'>");
    if (state.cal.sel) {
      h.push("<div class='cal-events-head'><span class='panel-title'>" + esc(t("calendar.dayEvents", { date: fmtDate(state.cal.sel) })) + "</span></div>");
    }
    var shownEvents = state.cal.sel ? (map[state.cal.sel] || []).map(function (c) { return { c: c, d: state.cal.sel }; }) : monthEvents;
    if (!shownEvents.length) {
      h.push("<p class='prose'>" + esc(t("calendar.noEvents")) + "</p>");
    } else {
      h.push("<div class='cal-events-list'>");
      shownEvents.forEach(function (row) { h.push(eventRow(row.c, true)); });
      h.push("</div>");
    }
    h.push("</div></div></div>");

    var undated = state.data.filter(function (c) { return !c.registrationDeadline; });
    if (undated.length) {
      h.push("<div class='wrap page-body'><div class='tba-block'><h2 class='panel-title'>" + esc(t("calendar.undated")) + "</h2><p class='prose' style='margin-bottom:12px'>" + esc(t("calendar.undatedSub")) + "</p><div class='tba-list'>");
      sortList(undated).forEach(function (c) { h.push("<a class='tba-pill' href='#/c/" + esc(c.id) + "'>" + esc(c.name) + "</a>"); });
      h.push("</div></div></div>");
    }
    return h.join("");
  }

  /* ---------- stats ---------- */
  function countBy(list, fn) {
    var out = Object.create(null);
    list.forEach(function (c) {
      var keys = fn(c);
      if (!keys) return;
      if (!Array.isArray(keys)) keys = [keys];
      keys.forEach(function (k) { out[k] = (out[k] || 0) + 1; });
    });
    return out;
  }

  function barsHTML(rows) {
    var max = 1;
    rows.forEach(function (r) { if (r.n > max) max = r.n; });
    return rows.map(function (r) {
      var pct = Math.max(2, Math.round(r.n / max * 100));
      return "<div class='bar-row'><span class='bar-label' title='" + esc(r.label) + "'>" + esc(r.label) + "</span><span class='bar-track'><span class='bar-fill' style='width:" + pct + "%;--s-color:" + (r.color || "var(--accent)") + "'></span></span><span class='bar-value'>" + r.n + "</span></div>";
    }).join("");
  }

  function panelHTML(title, inner) {
    return "<div class='panel'><div class='panel-title'>" + esc(title) + "</div><div class='bars'>" + inner + "</div></div>";
  }

  function statsHTML() {
    var all = state.data;
    var c = { open: 0, soon: 0, tba: 0, closed: 0 };
    all.forEach(function (x) { c[deadlineInfo(x).key] += 1; });
    var bySub = countBy(all, function (x) { return x.subjects; });
    var byDiff = countBy(all, function (x) { return x.difficulty; });
    var byFmt = countBy(all, function (x) { return x.format; });
    var byReg = countBy(all, function (x) { return x.region; });
    var byCountry = countBy(all, function (x) { return x.country || ""; });

    var h = [];
    h.push(pageHead(t("stats.title"), t("stats.subtitle")));
    h.push("<div class='wrap page-body'>");
    h.push("<div class='stats-cards'>");
    [["stats.total", all.length], ["stats.open", c.open + c.soon], ["stats.soon", c.soon], ["stats.tba", c.tba]].forEach(function (s) {
      h.push("<div class='stat-card'><div class='stat-num'>" + fmtNum(s[1]) + "</div><div class='stat-label'>" + esc(t(s[0])) + "</div></div>");
    });
    h.push("</div><div class='stats-grid'>");

    var subRows = SUBJECTS.filter(function (s) { return bySub[s]; }).map(function (s) {
      return { label: t("subject." + s), n: bySub[s], color: SUBJECT_COLOR[s] };
    }).sort(function (a, b) { return b.n - a.n; });
    h.push(panelHTML(t("stats.bySubject"), barsHTML(subRows)));

    h.push(panelHTML(t("stats.byDifficulty"), barsHTML(DIFFS.map(function (d) {
      return { label: t("diff." + d), n: byDiff[d] || 0, color: DIFF_STYLE[d][0] };
    }))));

    h.push(panelHTML(t("stats.byFormat"), barsHTML(FORMATS.map(function (f) {
      return { label: t("fmt." + f), n: byFmt[f] || 0 };
    }))));

    h.push(panelHTML(t("stats.byRegion"), barsHTML(["worldwide", "restricted"].map(function (r) {
      return { label: t("region." + r), n: byReg[r] || 0 };
    }))));

    var top = Object.keys(byCountry).filter(function (k) { return k; }).map(function (k) {
      return { label: k, n: byCountry[k] };
    }).sort(function (a, b) { return b.n - a.n; }).slice(0, 10);
    h.push("<div class='panel'><div class='panel-title'>" + esc(t("stats.topCountries")) + "</div><div class='country-list'>" +
      top.map(function (r) { return "<span class='country-pill'>" + esc(r.label) + " <b>" + r.n + "</b></span>"; }).join("") + "</div></div>");

    h.push("</div></div>");
    return h.join("");
  }

  /* ---------- saved ---------- */
  function savedHTML() {
    var list = state.saved.map(function (id) { return state.byId[id]; }).filter(Boolean).reverse();
    var h = [pageHead(t("saved.title"), t("saved.subtitle"))];
    h.push("<div class='wrap page-body'>");
    if (!list.length) {
      h.push(emptyHTML(t("saved.empty"), "", t("saved.emptyCta"), "go-browse"));
    } else {
      h.push("<p class='results-count' style='margin-bottom:16px'>" + esc(t("saved.count", { n: fmtNum(list.length) })) + "</p>");
      h.push("<div class='results-grid'>" + list.map(cardHTML).join("") + "</div>");
    }
    h.push("</div>");
    return h.join("");
  }

  /* ---------- compare ---------- */
  function cmpCell(value) {
    return value ? esc(value) : "<span style='color:var(--faint)'>" + esc(t("compare.none")) + "</span>";
  }

  function compareHTML() {
    var list = state.compare.map(function (id) { return state.byId[id]; }).filter(Boolean);
    var h = [pageHead(t("compare.title"), t("compare.subtitle"))];
    h.push("<div class='wrap page-body'>");
    if (!list.length) {
      h.push("<div class='compare-empty'>" + icon("i-columns") + "<div class='empty-title'>" + esc(t("compare.empty")) + "</div><p class='prose' style='margin:6px auto 16px'>" + esc(t("compare.emptyHint")) + "</p><button type='button' class='btn' data-act='go-browse'>" + esc(t("nav.browse")) + "</button></div>");
      h.push("</div>");
      return h.join("");
    }
    h.push("<div class='compare-scroll'><table class='compare-table'><thead><tr><th></th>");
    list.forEach(function (c) {
      h.push("<th><div class='compare-col-head'><a href='#/c/" + esc(c.id) + "'>" + esc(c.name) + "</a><button type='button' class='compare-remove' data-act='compare-remove' data-id='" + esc(c.id) + "'>" + esc(t("compare.remove")) + "</button></div></th>");
    });
    h.push("</tr></thead><tbody>");

    function row(label, fn) {
      h.push("<tr><th>" + esc(label) + "</th>");
      list.forEach(function (c) { h.push("<td>" + fn(c) + "</td>"); });
      h.push("</tr>");
    }
    row(t("compare.subject"), function (c) { return c.subjects.map(function (s) { return esc(t("subject." + s)); }).join("<br>"); });
    row(t("compare.difficulty"), function (c) { return cmpCell(t("diff." + c.difficulty)); });
    row(t("compare.format"), function (c) { return cmpCell(t("fmt." + c.format)); });
    row(t("compare.team"), function (c) { return cmpCell(teamText(c)); });
    row(t("compare.ages"), function (c) { return cmpCell(agesText(c)); });
    row(t("compare.region"), function (c) { return c.region === "worldwide" ? cmpCell(t("region.worldwide")) : "<span title='" + esc(c.regionNote) + "'>" + esc(t("region.restricted")) + "</span>"; });
    row(t("compare.fee"), function (c) { return cmpCell(money(c)); });
    row(t("compare.deadline"), function (c) {
      var st = deadlineInfo(c);
      return "<span class='status-dot " + st.key + "' style='display:inline-block;margin-right:5px'></span>" + cmpCell(deadlineMain(c));
    });
    row(t("compare.prizes"), function (c) { return cmpCell(c.prizes); });
    row(t("compare.rounds"), function (c) { return cmpCell(c.rounds); });
    row(t("compare.prep"), function (c) { return c.prepHours != null ? esc(t("detail.prepHours", { n: c.prepHours })) : cmpCell(""); });
    row(t("compare.website"), function (c) {
      return c.url ? "<a class='link-item' style='padding:4px 8px' href='" + esc(c.url) + "' target='_blank' rel='noopener'>" + esc(t("detail.official")) + icon("i-external") + "</a>" : cmpCell("");
    });
    h.push("</tbody></table></div>");
    if (list.length < 2) h.push("<p class='result-foot'>" + esc(t("compare.emptyHint")) + "</p>");
    h.push("</div>");
    return h.join("");
  }

  function notFoundHTML() {
    return pageHead(t("notfound.title"), t("notfound.text")) +
      "<div class='wrap page-body'>" + emptyHTML(t("notfound.title"), t("notfound.text"), t("notfound.cta"), "go-browse") + "</div>";
  }

  function errorHTML() {
    return pageHead(t("common.error"), t("common.errorHint")) +
      "<div class='wrap page-body'><div class='notice'>" + icon("i-close") + "<span>" + esc(t("common.errorHint")) + "</span></div>" +
      "<button type='button' class='btn' style='margin-top:18px' data-act='retry'>" + esc(t("common.retry")) + "</button></div>";
  }

  /* ---------- chrome ---------- */
  function applyChrome() {
    document.documentElement.lang = state.lang;
    document.documentElement.setAttribute("data-theme", state.theme);
    $$("[data-i18n]").forEach(function (node) {
      node.textContent = t(node.getAttribute("data-i18n"));
    });
    $$("[data-i18n-aria]").forEach(function (node) {
      node.setAttribute("aria-label", t(node.getAttribute("data-i18n-aria")));
    });
    var themeBtn = document.getElementById("theme-toggle");
    if (themeBtn) {
      themeBtn.setAttribute("aria-label", t("theme.toggle"));
      themeBtn.setAttribute("title", t("theme.toggle"));
    }
    var sel = document.getElementById("lang-select");
    if (sel) sel.value = state.lang;
    var active = state.route.name === "detail" ? "browse" : state.route.name;
    $$("[data-nav]").forEach(function (a) {
      a.classList.toggle("active", a.getAttribute("data-nav") === active);
    });
  }

  function updateFooter() {
    var el = document.getElementById("footer-updated");
    if (!el) return;
    var max = "";
    state.data.forEach(function (c) { if (c.verified > max) max = c.verified; });
    el.textContent = max ? t("footer.updated", { date: fmtDate(max) }) : "";
  }

  function updateSaveUI() {
    $$("[data-act='save']").forEach(function (btn) {
      var id = btn.getAttribute("data-id");
      var on = state.saved.indexOf(id) >= 0;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      if (btn.classList.contains("card-save")) btn.classList.toggle("is-saved", on);
      if (btn.id === "detail-save") btn.classList.toggle("is-saved", on);
    });
    var label = document.getElementById("detail-save-label");
    var detailBtn = document.getElementById("detail-save");
    if (label && detailBtn) label.textContent = t(state.saved.indexOf(detailBtn.getAttribute("data-id")) >= 0 ? "detail.saved" : "detail.save");
  }

  function updateCompareUI() {
    var n = state.compare.length;
    var bar = document.getElementById("compare-bar");
    var cnt = document.getElementById("compare-count");
    var show = n > 0 && state.route.name !== "compare";
    if (bar) {
      bar.hidden = !show;
      bar.classList.toggle("show", show);
    }
    if (cnt) cnt.textContent = t("compare.bar", { n: n });
    $$("[data-act='compare']").forEach(function (btn) {
      var id = btn.getAttribute("data-id");
      var on = state.compare.indexOf(id) >= 0;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      if (btn.classList.contains("card-cmp")) btn.classList.toggle("is-on", on);
      if (btn.id === "detail-compare") btn.classList.toggle("active", on);
    });
    var lbl = document.getElementById("detail-compare-label");
    var cmpBtn = document.getElementById("detail-compare");
    if (lbl && cmpBtn) lbl.textContent = t(state.compare.indexOf(cmpBtn.getAttribute("data-id")) >= 0 ? "detail.addedCompare" : "detail.addCompare");
  }

  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2200);
  }

  /* ---------- mutations ---------- */
  function toggleSave(id) {
    var i = state.saved.indexOf(id);
    if (i >= 0) { state.saved.splice(i, 1); toast(t("toast.removed")); }
    else { state.saved.push(id); toast(t("toast.saved")); }
    lsWrite("saved", state.saved);
    updateSaveUI();
    if (state.route.name === "saved") render();
  }

  function toggleCompare(id) {
    var i = state.compare.indexOf(id);
    if (i >= 0) { state.compare.splice(i, 1); toast(t("toast.compareRemoved")); }
    else {
      if (state.compare.length >= 3) { toast(t("toast.compareLimit")); return; }
      state.compare.push(id);
      toast(t("toast.compareAdded"));
    }
    lsWrite("compare", state.compare);
    updateCompareUI();
    if (state.route.name === "compare") render();
  }

  function toggleChip(group, value) {
    var f = state.filters;
    if (group === "team") {
      f.team = f.team === value ? "" : value;
    } else {
      var arr = f[group];
      var i = arr.indexOf(value);
      if (i >= 0) arr.splice(i, 1); else arr.push(value);
    }
    state.shown = PAGE_SIZE;
    refreshFilters();
  }

  function clearFilters() {
    state.filters = { subjects: [], difficulty: [], format: [], team: "", worldwide: false, free: false, gradeSystem: "age", gradeValue: "" };
    state.q = "";
    state.shown = PAGE_SIZE;
    render();
  }

  /* ---------- filters drawer ---------- */
  function openFilters() {
    document.body.classList.add("filters-open", "no-scroll");
    var ov = document.getElementById("drawer-overlay");
    if (ov) ov.hidden = false;
  }
  function closeFilters() {
    document.body.classList.remove("filters-open", "no-scroll");
    var ov = document.getElementById("drawer-overlay");
    if (ov) ov.hidden = true;
  }

  /* ---------- routing ---------- */
  function parseHash() {
    var raw = (window.location.hash || "").replace(/^#/, "");
    if (!raw || raw === "/") return { name: "browse" };
    var parts = raw.split("/").filter(Boolean);
    if (parts[0] === "c" && parts[1]) return { name: "detail", id: decodeURIComponent(parts[1]) };
    if (["calendar", "stats", "saved", "compare"].indexOf(parts[0]) >= 0) return { name: parts[0] };
    return { name: "browse" };
  }

  function render() {
    var view = document.getElementById("view");
    if (!view) return;
    if (!state.ready) { view.innerHTML = state.error ? errorHTML() : "<div class='spinner'></div>"; return; }
    var r = state.route;
    var html = "";
    if (r.name === "browse") html = browseHTML();
    else if (r.name === "detail") html = detailHTML(state.byId[r.id]);
    else if (r.name === "calendar") html = calendarHTML();
    else if (r.name === "stats") html = statsHTML();
    else if (r.name === "saved") html = savedHTML();
    else if (r.name === "compare") html = compareHTML();
    else html = notFoundHTML();
    view.innerHTML = html;
    applyChrome();
    updateSaveUI();
    updateCompareUI();
    updateFooter();
    var cur = r.name === "detail" ? state.byId[r.id] : null;
    var titles = { browse: t("nav.browse"), calendar: t("calendar.title"), stats: t("stats.title"), saved: t("saved.title"), compare: t("compare.title"), detail: cur ? cur.name : t("notfound.title") };
    document.title = "WC WebComp \u2014 " + (titles[r.name] || t("nav.browse"));
  }

  function go(hash) {
    if (window.location.hash === hash) { render(); return; }
    window.location.hash = hash;
  }

  function focusSearch() {
    if (state.route.name !== "browse") {
      go("#/");
      setTimeout(function () {
        var q = document.getElementById("q");
        if (q) q.focus();
      }, 60);
      return;
    }
    var q = document.getElementById("q");
    if (q) { q.focus(); q.select(); }
  }

  /* ---------- theme / language ---------- */
  function setTheme(value) {
    state.theme = value;
    document.documentElement.setAttribute("data-theme", value);
    lsWrite("theme", value);
    var meta = document.querySelector("meta[name='color-scheme']");
    if (meta) meta.setAttribute("content", value === "dark" ? "dark" : "light dark");
  }

  function detectTheme() {
    return "light";
  }

  function buildLangSelect() {
    var sel = document.getElementById("lang-select");
    if (!sel) return;
    sel.innerHTML = window.WC.langs.map(function (l) {
      return "<option value='" + l.code + "'>" + esc(l.label) + "</option>";
    }).join("");
    sel.value = state.lang;
  }

  function setLang(code) {
    if (!window.WC.dicts[code]) return;
    state.lang = code;
    lsWrite("lang", code);
    document.documentElement.lang = code;
    applyChrome();
    render();
  }

  /* ---------- events ---------- */
  function bindEvents() {
    document.addEventListener("click", function (ev) {
      var el = ev.target.closest ? ev.target.closest("[data-act]") : null;
      if (!el) return;
      var act = el.getAttribute("data-act");
      var id = el.getAttribute("data-id");
      if (act === "open") {
        if (ev.target.closest("button") && ev.target.closest("button") !== el) return;
        if (!id) return;
        go("#/c/" + id);
      } else if (act === "save") {
        ev.stopPropagation();
        if (id) toggleSave(id);
      } else if (act === "compare") {
        ev.stopPropagation();
        if (id) toggleCompare(id);
      } else if (act === "chip") {
        toggleChip(el.getAttribute("data-group"), el.getAttribute("data-value"));
      } else if (act === "grade-system") {
        state.filters.gradeSystem = el.getAttribute("data-value");
        state.filters.gradeValue = "";
        state.shown = PAGE_SIZE;
        refreshFilters();
      } else if (act === "clear-filters") {
        clearFilters();
      } else if (act === "go-browse") {
        go("#/");
      } else if (act === "open-filters") {
        openFilters();
      } else if (act === "close-filters") {
        closeFilters();
      } else if (act === "load-more") {
        state.shown += PAGE_SIZE;
        refreshResults();
      } else if (act === "cal-prev") {
        state.cal.m -= 1;
        if (state.cal.m < 0) { state.cal.m = 11; state.cal.y -= 1; }
        state.cal.sel = null;
        render();
      } else if (act === "cal-next") {
        state.cal.m += 1;
        if (state.cal.m > 11) { state.cal.m = 0; state.cal.y += 1; }
        state.cal.sel = null;
        render();
      } else if (act === "cal-today") {
        initCal();
        render();
      } else if (act === "cal-day") {
        var date = el.getAttribute("data-date");
        state.cal.sel = state.cal.sel === date ? null : date;
        render();
      } else if (act === "compare-remove") {
        if (id) { state.compare = state.compare.filter(function (x) { return x !== id; }); lsWrite("compare", state.compare); render(); }
      } else if (act === "retry") {
        state.error = null;
        state.ready = false;
        render();
        boot();
      }
    });

    document.addEventListener("change", function (ev) {
      var el = ev.target;
      if (el.id === "lang-select") { setLang(el.value); return; }
      if (el.id === "sort") { state.sort = el.value; state.shown = PAGE_SIZE; refreshResults(); return; }
      if (el.id === "grade-select") { state.filters.gradeValue = el.value; state.shown = PAGE_SIZE; refreshFilters(); return; }
      var key = el.getAttribute("data-key");
      if (key) {
        state.filters[key] = el.checked;
        state.shown = PAGE_SIZE;
        refreshResults();
      }
    });

    document.addEventListener("input", function (ev) {
      var el = ev.target;
      if (el.id === "q") {
        state.q = el.value;
        state.shown = PAGE_SIZE;
        refreshResults();
      }
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { closeFilters(); return; }
      var tag = (ev.target.tagName || "").toLowerCase();
      if (ev.key === "/" && tag !== "input" && tag !== "textarea" && !ev.target.isContentEditable) {
        ev.preventDefault();
        focusSearch();
        return;
      }
      if ((ev.key === "Enter" || ev.key === " ") && ev.target.getAttribute && ev.target.getAttribute("data-act") === "open") {
        ev.preventDefault();
        go("#/c/" + ev.target.getAttribute("data-id"));
      }
    });

    window.addEventListener("hashchange", function () {
      state.route = parseHash();
      state.shown = PAGE_SIZE;
      closeFilters();
      var ov = document.getElementById("drawer-overlay");
      if (ov) ov.hidden = true;
      render();
      window.scrollTo(0, 0);
    });

    var themeBtn = document.getElementById("theme-toggle");
    if (themeBtn) themeBtn.addEventListener("click", function () { setTheme(state.theme === "dark" ? "light" : "dark"); });
    var jump = document.getElementById("search-jump");
    if (jump) jump.addEventListener("click", focusSearch);
    var ov2 = document.getElementById("drawer-overlay");
    if (ov2) ov2.addEventListener("click", closeFilters);
    var compareOpen = document.getElementById("compare-open");
    if (compareOpen) compareOpen.addEventListener("click", function () { go("#/compare"); });
    var compareClear = document.getElementById("compare-clear");
    if (compareClear) compareClear.addEventListener("click", function () {
      state.compare = [];
      lsWrite("compare", []);
      updateCompareUI();
      if (state.route.name === "compare") render();
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    loadData().then(function (raw) {
      state.data = normalize(raw);
      state.byId = Object.create(null);
      state.data.forEach(function (c) { state.byId[c.id] = c; });
      state.saved = state.saved.filter(function (id) { return !!state.byId[id]; });
      state.compare = state.compare.filter(function (id) { return !!state.byId[id]; });
      lsWrite("saved", state.saved);
      lsWrite("compare", state.compare);
      state.ready = true;
      render();
    }).catch(function () {
      state.error = "load";
      state.ready = false;
      render();
    });
  }

  function init() {
    state.lang = lsRead("lang", "en");
    if (!window.WC.dicts[state.lang]) state.lang = "en";
    state.theme = lsRead("theme", detectTheme());
    state.saved = lsRead("saved", []) || [];
    state.compare = lsRead("compare", []) || [];
    if (!Array.isArray(state.saved)) state.saved = [];
    if (!Array.isArray(state.compare)) state.compare = [];
    state.route = parseHash();
    setTheme(state.theme);
    buildLangSelect();
    bindEvents();
    applyChrome();
    state.ready = false;
    render();
    boot();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
