/* EventCompass — Calm Structural Design UI
   Vanilla ES5, no build step. Data is loaded from window.WC_DATA. */
(function () {
  "use strict";

  var WC = window.WC;
  if (!WC) return;

  var LS = "wc.";
  var SUBJECTS = ["mathematics", "physics", "chemistry", "biology", "computer-science", "engineering", "business-economics", "humanities", "writing-literature", "debate-public-speaking", "arts-design", "interdisciplinary"];
  var DIFFS = ["beginner", "intermediate", "advanced", "elite"];
  var FORMATS = ["online", "offline", "hybrid"];
  var PAGE_SIZE = 30;
  var ALIASES = {
    mathematics: ["maths", "math", "olympiad", "amc"],
    physics: ["phys"],
    chemistry: ["chem"],
    biology: ["bio"],
    "computer-science": ["cs", "coding", "programming", "informatics", "hackathon"],
    engineering: ["robotics", "robot", "stem"],
    "business-economics": ["business", "economics", "econ", "finance", "entrepreneurship"],
    humanities: ["history", "philosophy", "geography", "psychology", "linguistics"],
    "writing-literature": ["writing", "essay", "literature", "poetry"],
    "debate-public-speaking": ["debate", "mun", "speaking", "model un"],
    "arts-design": ["art", "design", "photography", "film"],
    interdisciplinary: ["interdisciplinary", "science"]
  };

  var state = {
    data: [], byId: Object.create(null), ready: false, error: null,
    lang: "en", theme: "light",
    route: { name: "browse", id: null },
    q: "", sort: "deadline", shown: PAGE_SIZE,
    filters: { subjects: [], difficulty: [], format: [], team: "", region: "", fee: "", deadline: "", grade: "", prep: "", countries: [], eligibleOnly: false },
    saved: [], compare: [], profile: null,
    pal: { q: "", idx: 0, items: [], open: false },
    drawerId: null,
    cal: { y: 0, m: 0, sel: "" },
    toastTimer: null,
    lastFocus: null
  };

  var view = document.getElementById("view");

  function t(key, vars) { return WC.t(state.lang, key, vars); }
  function locale() { return WC.locale(state.lang); }
  function esc(v) {
    return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function icon(name, cls) {
    var n = String(name || "").replace(/^i-/, "");
    return '<svg class="icon ' + (cls || "") + '" aria-hidden="true"><use href="#i-' + n + '"></use></svg>';
  }
  function lsRead(key, def) {
    try {
      var raw = window.localStorage.getItem(LS + key);
      if (raw == null) return def;
      return JSON.parse(raw);
    } catch (e) { return def; }
  }
  function lsWrite(key, val) {
    try { window.localStorage.setItem(LS + key, JSON.stringify(val)); } catch (e) {}
  }

  var SAVED_STATUS = ["interested", "preparing", "registered", "submitted", "result"];

  function normalizeSavedItem(x) {
    if (typeof x === "string") return { id: x, status: "interested", notes: "", updatedAt: "" };
    if (!x || typeof x !== "object" || !x.id) return null;
    return {
      id: String(x.id),
      status: SAVED_STATUS.indexOf(x.status) >= 0 ? x.status : "interested",
      notes: String(x.notes || ""),
      updatedAt: String(x.updatedAt || "")
    };
  }
  function savedItem(id) {
    for (var i = 0; i < state.saved.length; i++) { if (state.saved[i].id === id) return state.saved[i]; }
    return null;
  }
  function savedIds() { return state.saved.map(function (s) { return s.id; }); }
  function isSaved(id) { return !!savedItem(id); }
  function persistSaved() { lsWrite("saved.v2", state.saved); }
  function migrateSaved(raw) {
    var out = [], seen = {};
    if (!Array.isArray(raw)) return out;
    raw.forEach(function (x) {
      var it = normalizeSavedItem(x);
      if (it && !seen[it.id]) { seen[it.id] = 1; out.push(it); }
    });
    return out;
  }
  function updateSaved(id, patch) {
    var it = savedItem(id);
    if (!it) return;
    for (var k in patch) { if (Object.prototype.hasOwnProperty.call(patch, k)) it[k] = patch[k]; }
    it.updatedAt = new Date().toISOString();
    persistSaved();
  }

  function normalizeProfile(p) {
    if (!p || typeof p !== "object") return null;
    var out = { age: null, country: "", subjects: [], formats: [], team: "", maxFee: null, weeklyHours: null };
    var age = parseInt(p.age, 10);
    if (age >= 11 && age <= 19) out.age = age;
    out.country = String(p.country || "");
    if (Array.isArray(p.subjects)) out.subjects = p.subjects.filter(function (s) { return SUBJECTS.indexOf(s) >= 0; });
    if (Array.isArray(p.formats)) out.formats = p.formats.filter(function (f) { return FORMATS.indexOf(f) >= 0; });
    if (p.team === "individual" || p.team === "team") out.team = p.team;
    if (p.maxFee !== null && p.maxFee !== undefined && p.maxFee !== "" && isFinite(p.maxFee)) out.maxFee = Math.max(0, Number(p.maxFee));
    if (p.weeklyHours !== null && p.weeklyHours !== undefined && p.weeklyHours !== "" && isFinite(p.weeklyHours)) out.weeklyHours = Math.min(60, Math.max(1, Number(p.weeklyHours)));
    if (out.age === null && !out.country && !out.subjects.length && !out.formats.length && !out.team && out.maxFee === null && out.weeklyHours === null) return null;
    return out;
  }
  function loadProfile() { return normalizeProfile(lsRead("profile.v1", null)); }
  function profileSet() { return !!state.profile; }
  function saveProfile(p) {
    state.profile = normalizeProfile(p);
    if (state.profile) lsWrite("profile.v1", state.profile);
    else { try { window.localStorage.removeItem(LS + "profile.v1"); } catch (e) {} }
  }
  function eligibilityOf(c) {
    if (!state.profile || !window.WCCore) return null;
    return window.WCCore.eligibility(state.profile, c);
  }

  /* ---------------- profile ---------------- */
  function checkChoice(value, label, checked) {
    return '<label class="check"><input type="checkbox" value="' + esc(value) + '"' + (checked ? " checked" : "") + "><span>" + esc(label) + "</span></label>";
  }
  function buildProfileForm() {
    var p = state.profile || {};
    var countries = {};
    state.data.forEach(function (c) { if (c.country) countries[c.country] = 1; });
    var sel = document.getElementById("pf-country");
    if (sel) {
      var opts = '<option value="">' + esc(t("common.any")) + "</option>";
      Object.keys(countries).sort(function (a, b) { return a.localeCompare(b, "en"); }).forEach(function (c) {
        if (c !== "International") opts += '<option value="' + esc(c) + '">' + esc(c) + "</option>";
      });
      if (p.country) opts += '<option value="' + esc(p.country) + '">' + esc(p.country) + "</option>";
      sel.innerHTML = opts;
      sel.value = p.country || "";
    }
    var setVal = function (id, v) { var el = document.getElementById(id); if (el) el.value = v == null ? "" : v; };
    setVal("pf-age", p.age);
    setVal("pf-team", p.team || "");
    setVal("pf-fee", p.maxFee);
    setVal("pf-hours", p.weeklyHours);
    var subs = document.getElementById("pf-subjects");
    if (subs) subs.innerHTML = SUBJECTS.map(function (s) { return checkChoice(s, t("subject." + s), (p.subjects || []).indexOf(s) >= 0); }).join("");
    var fmts = document.getElementById("pf-formats");
    if (fmts) fmts.innerHTML = FORMATS.map(function (f) { return checkChoice(f, t("fmt." + f), (p.formats || []).indexOf(f) >= 0); }).join("");
  }
  function openProfileDialog() {
    buildProfileForm();
    var d = document.getElementById("profile-dialog");
    if (!d) return;
    if (typeof d.showModal === "function") { if (!d.open) d.showModal(); }
    else d.setAttribute("open", "");
    var age = document.getElementById("pf-age");
    if (age) setTimeout(function () { try { age.focus(); } catch (e) {} }, 20);
  }
  function closeProfileDialog() {
    var d = document.getElementById("profile-dialog");
    if (!d) return;
    if (typeof d.close === "function" && d.open) d.close();
    else d.removeAttribute("open");
    var btn = document.getElementById("profile-open");
    if (btn) { try { btn.focus(); } catch (e) {} }
  }
  function readProfileForm() {
    var p = { age: null, country: "", subjects: [], formats: [], team: "", maxFee: null, weeklyHours: null };
    var age = document.getElementById("pf-age");
    if (age && age.value !== "") p.age = parseInt(age.value, 10);
    var country = document.getElementById("pf-country");
    if (country) p.country = country.value;
    var team = document.getElementById("pf-team");
    if (team) p.team = team.value;
    var fee = document.getElementById("pf-fee");
    if (fee && fee.value !== "") p.maxFee = parseInt(fee.value, 10);
    var hours = document.getElementById("pf-hours");
    if (hours && hours.value !== "") p.weeklyHours = parseInt(hours.value, 10);
    var subs = document.getElementById("pf-subjects");
    if (subs) subs.querySelectorAll("input:checked").forEach(function (i) { p.subjects.push(i.value); });
    var fmts = document.getElementById("pf-formats");
    if (fmts) fmts.querySelectorAll("input:checked").forEach(function (i) { p.formats.push(i.value); });
    return p;
  }
  function refreshAfterProfile() {
    if (state.route.name === "browse") {
      var page = document.getElementById("browse-page");
      if (page) { page.outerHTML = browseHTML(); refreshBrowse(); }
    } else if (state.route.name === "detail") {
      renderDrawer();
    } else if (state.route.name === "saved" || state.route.name === "compare") {
      renderPage(state.route);
    }
    applyChrome();
  }
  function submitProfile(e) {
    if (e) e.preventDefault();
    saveProfile(readProfileForm());
    closeProfileDialog();
    refreshAfterProfile();
    showToast(t("profile.saved"));
  }
  function clearProfile() {
    state.profile = null;
    try { window.localStorage.removeItem(LS + "profile.v1"); } catch (e) {}
    closeProfileDialog();
    refreshAfterProfile();
    showToast(t("profile.cleared"));
  }
  function profileSummaryHTML() {
    var p = state.profile;
    if (!p) {
      return '<div class="profile-card"><span class="profile-icon">' + icon("user") + "</span>" +
        '<div class="profile-card-main"><strong>' + esc(t("profile.ctaTitle")) + "</strong><span>" + esc(t("profile.ctaSub")) + "</span></div>" +
        '<button class="btn btn-sm" type="button" data-act="profile-open">' + esc(t("profile.setUp")) + "</button></div>";
    }
    var bits = [];
    if (p.age != null) bits.push(t("profile.summaryAge", { age: p.age }));
    if (p.country) bits.push(p.country);
    if (p.subjects.length) bits.push(p.subjects.map(function (s) { return t("subject." + s); }).join(", "));
    if (p.weeklyHours != null) bits.push(t("profile.summaryHours", { n: p.weeklyHours }));
    if (p.maxFee != null) bits.push(p.maxFee === 0 ? t("fee.free") : t("profile.summaryFee", { fee: p.maxFee }));
    return '<div class="profile-card is-set"><span class="profile-icon">' + icon("check") + "</span>" +
      '<div class="profile-card-main"><strong>' + esc(t("profile.summaryLabel")) + "</strong><span>" + esc(bits.join(" · ")) + "</span></div>" +
      '<button class="btn btn-sm" type="button" data-act="profile-open">' + esc(t("profile.edit")) + "</button></div>";
  }
  function eligibilityHTML(c) {
    var e = eligibilityOf(c);
    if (!e) return "";
    var title = e.verdict === "eligible" ? t("elig.eligible") : e.verdict === "not-eligible" ? t("elig.notEligible") : t("elig.check");
    var reasons = e.reasons.map(function (r) { return "<li>" + esc(t(r.key, r.vars)) + "</li>"; }).join("");
    return '<div class="d-callout is-' + e.verdict + '"><div class="d-callout-head">' + icon(e.verdict === "eligible" ? "check" : "user") +
      "<strong>" + esc(title) + "</strong></div>" +
      (reasons ? '<ul class="d-callout-list">' + reasons + "</ul>" : "") +
      '<button class="link-btn" type="button" data-act="profile-open">' + esc(t("profile.edit")) + "</button></div>";
  }
  function recReason(r) {
    var c = r.entry, p = state.profile || {};
    if (r.reasonKey === "rec.subject") {
      var s = c.subjects.filter(function (x) { return (p.subjects || []).indexOf(x) >= 0; })[0] || c.subjects[0];
      return t("rec.subject", { subject: t("subject." + s) });
    }
    if (r.reasonKey === "rec.age") return t("rec.age", { age: p.age });
    if (r.reasonKey === "rec.free") return t("rec.free");
    if (r.reasonKey === "rec.fee") return t("rec.fee");
    if (r.reasonKey === "rec.format") return t("rec.format", { format: t("fmt." + c.format) });
    if (r.reasonKey === "rec.prep") return t("rec.prep", { n: c.prepHours });
    if (r.reasonKey === "rec.deadline") return t("rec.deadline", { n: Math.max(0, deadlineOf(c).days || 0) });
    return t("rec.general");
  }
  function recommendationHTML() {
    if (!state.profile || !window.WCCore) return "";
    var unsaved = state.data.filter(function (c) { return !isSaved(c.id); });
    var recs = window.WCCore.rankRecommendations(state.profile, unsaved, window.WCCore.todayISO(), 3);
    if (!recs.length) return "";
    var rows = recs.map(function (r) {
      var c = r.entry, dl = deadlineOf(c);
      return '<button class="reco-row" type="button" data-act="open-row" data-id="' + esc(c.id) + '">' +
        '<span class="row-logo" aria-hidden="true">' + esc(initials(c)) + "</span>" +
        '<span class="reco-main"><span class="reco-name">' + esc(c.name) + "</span>" +
        '<span class="reco-reason">' + esc(recReason(r)) + "</span></span>" +
        '<span class="reco-dead is-' + dl.state + '"><span class="dot"></span>' + esc(deadlineLabel(c)) + "</span></button>";
    }).join("");
    return '<section class="reco"><div class="reco-head"><h2 class="reco-title">' + esc(t("rec.title")) + "</h2><span>" + esc(t("rec.sub")) + "</span></div>" + rows + "</section>";
  }

  /* ---------------- timeline ---------------- */
  function timelineHTML(c) {
    if (!c.eventDate && !c.resultsDate) return "";
    var today = window.WCCore ? window.WCCore.todayISO() : "";
    function stage(label, iso) {
      var cls = "timeline-row";
      if (!iso) cls += " is-unknown";
      else if (iso < today) cls += " is-past";
      else if (iso === today) cls += " is-today";
      return '<div class="' + cls + '"><span class="timeline-dot"></span><span class="timeline-label">' + esc(label) +
        '</span><span class="timeline-date mono">' + esc(iso ? fmtDate(iso) : t("timeline.unknown")) + "</span></div>";
    }
    return '<div class="d-section"><h3 class="d-section-title">' + esc(t("timeline.title")) + '</h3><div class="timeline">' +
      stage(t("timeline.registration"), c.registrationDeadline) +
      stage(t("timeline.event"), c.eventDate) +
      stage(t("timeline.results"), c.resultsDate) + "</div></div>";
  }
  function parseISO(s) {
    if (!s || typeof s !== "string") return null;
    var p = s.split("-");
    if (p.length !== 3) return null;
    var d = Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    return isNaN(d) ? null : d;
  }
  function todayUTC() {
    var n = new Date();
    return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  }
  function daysTo(iso) {
    if (window.WCCore) return window.WCCore.daysUntil(iso, window.WCCore.todayISO());
    var d = parseISO(iso);
    if (d == null) return null;
    return Math.round((d - todayUTC()) / 86400000);
  }
  function fmtDate(iso) {
    var d = parseISO(iso);
    if (d == null) return "";
    return new Date(d).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }
  function fmtDateLong(iso) {
    var d = parseISO(iso);
    if (d == null) return "";
    return new Date(d).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  }
  function fmtMonth(y, m) {
    return new Date(Date.UTC(y, m, 1)).toLocaleDateString(locale(), { month: "long", year: "numeric", timeZone: "UTC" });
  }
  function money(c) {
    if (c.fee === null) return t("fee.unknown");
    if (c.fee === 0) return t("fee.free");
    return (c.feeCurrency ? c.feeCurrency + " " : "") + c.fee;
  }
  function initials(c) {
    var src = c.organiser || c.name || "";
    var stop = /^(the|of|and|for|de|la|le|du|des|international|association|foundation|society|council|institute|institution|centre|center|company|inc|ltd|llc|gmbh|university|school|academy|board|trust|federation|union|committee|organising|organizing|national|global|world)$/i;
    var words = src.replace(/[^A-Za-z0-9\s]/g, " ").split(/\s+/).filter(function (w) { return w && !stop.test(w); });
    if (!words.length) return "WC";
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
  }
  var searchTimer = null;
  function debounceSearch() {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { refreshBrowse(); }, 110);
  }

  /* ---------------- data normalization ---------------- */
  function normalize(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.map(function (c) {
      var item = {
        id: String(c.id || c.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
        name: String(c.name || "Untitled"),
        shortName: String(c.shortName || ""),
        organiser: String(c.organiser || ""),
        country: String(c.country || ""),
        url: String(c.url || ""),
        sourceUrl: String(c.sourceUrl || ""),
        description: String(c.description || ""),
        subjects: Array.isArray(c.subjects) && c.subjects.length ? c.subjects.filter(function (s) { return SUBJECTS.indexOf(s) >= 0; }) : ["interdisciplinary"],
        difficulty: DIFFS.indexOf(c.difficulty) >= 0 ? c.difficulty : "intermediate",
        format: FORMATS.indexOf(c.format) >= 0 ? c.format : "online",
        team: c.team === "team" ? "team" : "individual",
        teamSize: String(c.teamSize || ""),
        ageMin: isFinite(c.ageMin) && c.ageMin !== null ? Number(c.ageMin) : null,
        ageMax: isFinite(c.ageMax) && c.ageMax !== null ? Number(c.ageMax) : null,
        region: c.region === "restricted" ? "restricted" : "worldwide",
        regionNote: String(c.regionNote || ""),
        fee: c.fee === null || c.fee === undefined || c.fee === "" ? null : Number(c.fee),
        feeCurrency: String(c.feeCurrency || ""),
        feeNote: String(c.feeNote || ""),
        prizes: String(c.prizes || ""),
        prizeLabel: String(c.prizeLabel || ""),
            registrationDeadline: c.registrationDeadline || null,
        deadlineStatus: String(c.deadlineStatus || (c.registrationDeadline ? "confirmed" : "tba")),
        deadlineWindow: String(c.deadlineWindow || ""),
        edition: String(c.edition || ""),
        registrationNote: String(c.registrationNote || ""),
        eventDate: c.eventDate || null,
        resultsDate: c.resultsDate || null,
        rounds: String(c.rounds || ""),
        syllabus: String(c.syllabus || ""),
        pastPapers: Array.isArray(c.pastPapers) ? c.pastPapers.filter(function (p) { return p && p.url; }).slice(0, 3) : [],
        prepHours: isFinite(c.prepHours) ? Number(c.prepHours) : null,
        verified: String(c.verified || ""),
        tags: Array.isArray(c.tags) ? c.tags.map(String) : []
      };
      if (item.subjects.length === 0) item.subjects = ["interdisciplinary"];
      if (!isFinite(item.fee)) item.fee = null;
      return item;
    });
  }

  function loadData() {
    return new Promise(function (resolve, reject) {
      if (window.WC_DATA && window.WC_DATA.length) { resolve(window.WC_DATA); return; }
      if (!window.fetch) { reject(new Error("fetch unavailable")); return; }
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; reject(new Error("timeout")); } }, 9000);
      window.fetch("../data/competitions.json", { cache: "no-store" }).then(function (res) {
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

  /* ---------------- deadline + filters ---------------- */
  function deadlineOf(c) {
    if (window.WCCore) {
      var info = window.WCCore.deadlineState(c);
      return { state: info.status, days: info.days };
    }
    if (!c.registrationDeadline) return { state: "tba", days: null };
    var d = daysTo(c.registrationDeadline);
    if (d == null) return { state: "tba", days: null };
    if (d < 0) return { state: "closed", days: d };
    if (d <= 30) return { state: "soon", days: d };
    return { state: "open", days: d };
  }
  function deadlineLabel(c) {
    var d = deadlineOf(c);
    if (d.state === "tba") return t("row.tba");
    if (d.state === "expected") return t("status.expectedWindow", { window: c.deadlineWindow || t("status.expected") });
    if (d.state === "rolling") return t("status.rolling");
    if (d.state === "closed") return t("row.closed");
    if (d.days === 0) return t("status.today");
    if (d.days === 1) return t("status.tomorrow");
    if (d.days <= 60) return t("row.endsIn", { n: d.days });
    return fmtDate(c.registrationDeadline);
  }
  function deadlineClass(c) { return "is-" + deadlineOf(c).state; }

  function ageText(c) {
    if (c.ageMin != null && c.ageMax != null) return t("grade.ageBand", { a: c.ageMin, b: c.ageMax });
    if (c.ageMin != null) return c.ageMin + "+";
    if (c.ageMax != null) return "\u2264" + c.ageMax;
    return t("card.agesAll");
  }
  function icsEventFor(c) {
    var st = deadlineOf(c).state;
    if (!c.registrationDeadline || (st !== "open" && st !== "soon")) return null;
    var elig = ageText(c) + " \u00b7 " + t("team." + c.team);
    if (c.region !== "worldwide" && c.regionNote) elig += " \u00b7 " + c.regionNote;
    return {
      uid: c.id + "@wcwebcomp",
      date: c.registrationDeadline,
      stamp: c.verified,
      summary: t("ics.summary", { name: c.name }),
      description: [
        c.organiser ? t("ics.organiser", { value: c.organiser }) : "",
        t("ics.fee", { value: money(c) }),
        t("ics.eligibility", { value: elig }),
        c.url || ""
      ].filter(Boolean).join("\n"),
      url: c.url
    };
  }
  function downloadICS(events, filename, calName) {
    if (!window.WCCore || !events.length) return false;
    var text = window.WCCore.buildICS(events, { name: calName });
    var blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    return true;
  }
  function downloadOneICS(c) {
    var ev = icsEventFor(c);
    if (!ev) { showToast(t("ics.unavailable")); return; }
    downloadICS([ev], c.id + ".ics", c.name);
  }
  function downloadSavedICS() {
    var list = state.saved.map(function (s) { return state.byId[s.id]; }).filter(Boolean);
    var events = [], skipped = 0;
    list.forEach(function (c) { var ev = icsEventFor(c); if (ev) events.push(ev); else skipped++; });
    if (!events.length) { showToast(t("ics.none")); return; }
    downloadICS(events, "eventcompass-deadlines.ics", "EventCompass saved deadlines");
    showToast(t("ics.savedNote", { n: events.length, skipped: skipped }));
  }

  function siteConfig() { return window.WC_CONFIG || {}; }
  function reportLinks(c) {
    var cfg = siteConfig();
    var email = String(cfg.contactEmail || "").trim();
    var repo = String(cfg.repoUrl || "").replace(/\/$/, "");
    var out = [];
    if (email || repo) {
      var subject = t("report.correctionSubject", { name: c.name, id: c.id });
      var body = t("report.body", {
        name: c.name,
        id: c.id,
        url: c.url || "\u2014",
        source: c.sourceUrl || "\u2014",
        verified: c.verified || "\u2014"
      });
      var href = email
        ? "mailto:" + email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body)
        : repo + "/issues/new?title=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
      out.push('<a class="d-link" href="' + esc(href) + '"' + (email ? "" : ' target="_blank" rel="noopener"') + ">" + esc(t("report.correction")) + icon("external") + "</a>");
    }
    if (email || repo) {
      var sSubject = t("report.suggestSubject");
      var sBody = t("report.suggestBody");
      var sHref = email
        ? "mailto:" + email + "?subject=" + encodeURIComponent(sSubject) + "&body=" + encodeURIComponent(sBody)
        : repo + "/issues/new?title=" + encodeURIComponent(sSubject) + "&body=" + encodeURIComponent(sBody);
      out.push('<a class="d-link" href="' + esc(sHref) + '"' + (email ? "" : ' target="_blank" rel="noopener"') + ">" + esc(t("report.suggest")) + icon("external") + "</a>");
    }
    return out.join("");
  }

  function gradeWindow(value) {
    if (!value) return null;
    if (value.indexOf("age-") === 0) {
      var p = value.slice(4).split("-");
      return [parseInt(p[0], 10), parseInt(p[1], 10)];
    }
    if (value.indexOf("us-") === 0) { var n = parseInt(value.slice(3), 10); return [n + 5, n + 5]; }
    if (value.indexOf("uk-") === 0) { var y = parseInt(value.slice(3), 10); return [y + 4, y + 4]; }
    if (value === "my-L6") return [18, 18];
    if (value === "my-U6") return [19, 19];
    if (value.indexOf("my-") === 0) { var f = parseInt(value.slice(3), 10); return [12 + f, 12 + f]; }
    return null;
  }
  function gradeLabel(value) {
    if (!value) return t("grade.any");
    if (value.indexOf("age-") === 0) {
      var p = value.slice(4).split("-");
      return t("grade.ageBand", { a: p[0], b: p[1] });
    }
    if (value.indexOf("us-") === 0) return t("grade.usValue", { n: value.slice(3) });
    if (value.indexOf("uk-") === 0) return t("grade.ukValue", { n: value.slice(3) });
    if (value === "my-L6") return t("grade.lower6");
    if (value === "my-U6") return t("grade.upper6");
    return t("grade.myValue", { n: value.slice(3) });
  }

  function matches(c) {
    var f = state.filters;
    if (f.subjects.length) {
      var hit = false;
      for (var i = 0; i < c.subjects.length; i++) { if (f.subjects.indexOf(c.subjects[i]) >= 0) { hit = true; break; } }
      if (!hit) return false;
    }
    if (f.difficulty.length && f.difficulty.indexOf(c.difficulty) < 0) return false;
    if (f.format.length && f.format.indexOf(c.format) < 0) return false;
    if (f.team && c.team !== f.team) return false;
    if (f.region === "worldwide" && c.region !== "worldwide") return false;
    if (f.region === "restricted" && c.region !== "restricted") return false;
    if (f.fee === "free" && c.fee !== 0) return false;
    if (f.fee === "paid" && !(c.fee > 0)) return false;
    if (f.deadline) {
      var d = deadlineOf(c);
      if (f.deadline === "tba" && d.state !== "tba") return false;
      if (f.deadline === "expected" && d.state !== "expected") return false;
      if (f.deadline === "rolling" && d.state !== "rolling") return false;
      if (f.deadline === "open" && !(d.state === "open" || d.state === "soon")) return false;
      if (f.deadline === "soon" && d.state !== "soon") return false;
      if (f.deadline === "year" && !(d.state === "open" || d.state === "soon")) return false;
    }
    if (f.prep) {
      var cap = parseInt(f.prep, 10);
      if (c.prepHours == null || c.prepHours > cap) return false;
    }
    if (f.countries.length && f.countries.indexOf(c.country) < 0) return false;
    if (f.eligibleOnly && state.profile) {
      var ev = window.WCCore ? window.WCCore.eligibility(state.profile, c) : null;
      if (ev && ev.verdict === "not-eligible") return false;
    }
    var w = gradeWindow(f.grade);
    if (w) {
      var a = c.ageMin == null ? 11 : c.ageMin;
      var b = c.ageMax == null ? 19 : c.ageMax;
      if (a > w[1] || b < w[0]) return false;
    }
    if (state.q) {
      var hay = haystack(c);
      var tokens = state.q.toLowerCase().split(/\s+/);
      for (var k = 0; k < tokens.length; k++) {
        if (tokens[k] && hay.indexOf(tokens[k]) < 0) return false;
      }
    }
    return true;
  }

  function haystack(c) {
    if (c._hay && c._hayLang === state.lang) return c._hay;
    var parts = [c.name, c.shortName, c.organiser, c.country, c.description, c.teamSize, c.regionNote, c.syllabus, c.rounds, c.prizes, c.prizeLabel, c.feeCurrency, String(c.fee)].concat(c.tags);
    c.subjects.forEach(function (s) {
      parts.push(s, t("subject." + s));
      var al = ALIASES[s] || [];
      for (var i = 0; i < al.length; i++) parts.push(al[i]);
    });
    parts.push(t("diff." + c.difficulty), t("fmt." + c.format), t("team." + c.team), t("region." + c.region));
    c._hay = parts.join(" \u00b7 ").toLowerCase();
    c._hayLang = state.lang;
    return c._hay;
  }

  function sortList(list) {
    var arr = list.slice();
    var mode = state.sort;
    arr.sort(function (a, b) {
      var ra = window.WCCore ? window.WCCore.deadlineRank(a) : (deadlineOf(a).state === "tba" ? 3 : 0);
      var rb = window.WCCore ? window.WCCore.deadlineRank(b) : (deadlineOf(b).state === "tba" ? 3 : 0);
      if (ra !== rb) return ra - rb;
      if (mode === "name") return a.name.localeCompare(b.name, locale());
      if (mode === "difficulty") {
        var d = DIFFS.indexOf(a.difficulty) - DIFFS.indexOf(b.difficulty);
        if (d) return d;
        return a.name.localeCompare(b.name, locale());
      }
      if (mode === "verified") {
        var v = String(b.verified).localeCompare(String(a.verified));
        if (v) return v;
        return a.name.localeCompare(b.name, locale());
      }
      var da = parseISO(a.registrationDeadline);
      var db = parseISO(b.registrationDeadline);
      if (da == null && db == null) {
        var wa = a.deadlineWindow || "";
        var wb = b.deadlineWindow || "";
        if (wa !== wb) return wa.localeCompare(wb, "en");
        return a.name.localeCompare(b.name, locale());
      }
      if (da == null) return 1;
      if (db == null) return -1;
      if (da !== db) return mode === "deadlineLate" ? db - da : da - db;
      return a.name.localeCompare(b.name, locale());
    });
    return arr;
  }

  function results() {
    return sortList(state.data.filter(matches));
  }

  /* ---------------- active filters ---------------- */
  function activeCounts() {
    var f = state.filters;
    return {
      category: f.subjects.length,
      eligibility: (f.grade ? 1 : 0) + (f.eligibleOnly ? 1 : 0),
      deadline: f.deadline ? 1 : 0,
      fee: f.fee ? 1 : 0,
      more: f.difficulty.length + f.format.length + (f.team ? 1 : 0) + (f.region ? 1 : 0) + (f.prep ? 1 : 0) + f.countries.length
    };
  }
  function moreCount() { var f = state.filters; return f.difficulty.length + f.format.length + (f.team ? 1 : 0) + (f.region ? 1 : 0) + (f.prep ? 1 : 0) + f.countries.length; }
  function hasFilters() {
    var f = state.filters;
    return !!(f.subjects.length || f.difficulty.length || f.format.length || f.team || f.region || f.fee || f.deadline || f.grade || f.prep || f.countries.length || f.eligibleOnly);
  }

  function chipsList() {
    var f = state.filters, out = [];
    f.subjects.forEach(function (s) { out.push({ id: "subject:" + s, label: t("subject." + s) }); });
    f.difficulty.forEach(function (d) { out.push({ id: "diff:" + d, label: t("diff." + d) }); });
    f.format.forEach(function (m) { out.push({ id: "fmt:" + m, label: t("fmt." + m) }); });
    if (f.grade) out.push({ id: "grade:" + f.grade, label: gradeLabel(f.grade) });
    if (f.eligibleOnly) out.push({ id: "eligible:1", label: t("filters.eligibleForMe") });
    if (f.deadline) out.push({ id: "deadline:" + f.deadline, label: deadlineFilterLabel(f.deadline) });
    if (f.fee) out.push({ id: "fee:" + f.fee, label: f.fee === "free" ? t("filters.freeOnly") : t("filters.paidOnly") });
    if (f.region) out.push({ id: "region:" + f.region, label: f.region === "worldwide" ? t("filters.worldwide") : t("region.restricted") });
    if (f.team) out.push({ id: "team:" + f.team, label: t("team." + f.team) });
    if (f.prep) out.push({ id: "prep:" + f.prep, label: t("filters.prepUnder", { n: f.prep }) });
    f.countries.forEach(function (c) { out.push({ id: "country:" + c, label: c }); });
    return out;
  }
  function deadlineFilterLabel(v) {
    if (v === "open") return t("filters.openNow");
    if (v === "soon") return t("filters.next30");
    if (v === "year") return t("filters.thisYear");
    if (v === "expected") return t("filters.expected");
    if (v === "rolling") return t("filters.rolling");
    return t("row.tba");
  }

  /* ---------------- rendering: browse ---------------- */
  function filterWrap(key, label, pop, n, extra) {
    return '<div class="filter" data-filter="' + key + '">' +
      '<button class="fbtn" type="button" data-act="toggle-pop" data-pop="' + key + '" aria-expanded="false" aria-haspopup="true">' +
      "<span>" + esc(label) + "</span>" +
      '<span class="fcount"' + (n ? "" : " hidden") + '>' + n + "</span>" +
      icon("chevron-down", "icon-chev") +
      "</button>" +
      '<div class="filter-pop' + (extra ? " " + extra : "") + '" id="pop-' + key + '" hidden>' + pop + "</div>" +
      "</div>";
  }
  function optCheck(scope, value, label, checked, count) {
    return '<label class="opt"><input type="checkbox" data-scope="' + scope + '" value="' + esc(value) + '"' + (checked ? " checked" : "") + ">" +
      '<span class="opt-text">' + esc(label) + "</span>" +
      (count != null ? '<span class="opt-count">' + count + "</span>" : "") + "</label>";
  }
  function optRadio(scope, value, label, checked) {
    return '<label class="opt"><input type="radio" name="' + scope + '" data-scope="' + scope + '" value="' + esc(value) + '"' + (checked ? " checked" : "") + ">" +
      '<span class="opt-text">' + esc(label) + "</span></label>";
  }
  function categoryPop() {
    var counts = {};
    state.data.forEach(function (c) { c.subjects.forEach(function (s) { counts[s] = (counts[s] || 0) + 1; }); });
    var html = "";
    SUBJECTS.forEach(function (s) {
      html += optCheck("subjects", s, t("subject." + s), state.filters.subjects.indexOf(s) >= 0, counts[s] || 0);
    });
    return html;
  }
  function gradePop() {
    var v = state.filters.grade;
    var html = "";
    if (state.profile) {
      html += optCheck("eligible", "1", t("filters.eligibleForMe"), state.filters.eligibleOnly) + '<div class="pop-sep"></div>';
    } else {
      html += '<button class="pop-link" type="button" data-act="profile-open">' + icon("user") + "<span>" + esc(t("profile.setUp")) + '</span></button><div class="pop-sep"></div>';
    }
    html += optRadio("grade", "", t("grade.any"), !v);
    html += '<div class="pop-title">' + esc(t("grade.age")) + "</div>";
    html += optRadio("grade", "age-11-13", t("grade.ageBand", { a: 11, b: 13 }), v === "age-11-13");
    html += optRadio("grade", "age-14-16", t("grade.ageBand", { a: 14, b: 16 }), v === "age-14-16");
    html += optRadio("grade", "age-17-19", t("grade.ageBand", { a: 17, b: 19 }), v === "age-17-19");
    html += '<div class="pop-title">' + esc(t("grade.us")) + "</div>";
    for (var u = 6; u <= 12; u++) html += optRadio("grade", "us-" + u, t("grade.usValue", { n: u }), v === "us-" + u);
    html += '<div class="pop-title">' + esc(t("grade.uk")) + "</div>";
    for (var y = 7; y <= 13; y++) html += optRadio("grade", "uk-" + y, t("grade.ukValue", { n: y }), v === "uk-" + y);
    html += '<div class="pop-title">' + esc(t("grade.my")) + "</div>";
    for (var f = 1; f <= 5; f++) html += optRadio("grade", "my-" + f, t("grade.myValue", { n: f }), v === "my-" + f);
    html += optRadio("grade", "my-L6", t("grade.lower6"), v === "my-L6");
    html += optRadio("grade", "my-U6", t("grade.upper6"), v === "my-U6");
    return html;
  }
  function deadlinePop() {
    var v = state.filters.deadline;
    return optRadio("deadline", "", t("common.any"), !v) +
      optRadio("deadline", "open", t("filters.openNow"), v === "open") +
      optRadio("deadline", "soon", t("filters.next30"), v === "soon") +
      optRadio("deadline", "year", t("filters.thisYear"), v === "year") +
      optRadio("deadline", "expected", t("filters.expected"), v === "expected") +
      optRadio("deadline", "rolling", t("filters.rolling"), v === "rolling") +
      optRadio("deadline", "tba", t("row.tba"), v === "tba");
  }
  function feePop() {
    var v = state.filters.fee;
    return optRadio("fee", "", t("common.any"), !v) +
      optRadio("fee", "free", t("filters.freeOnly"), v === "free") +
      optRadio("fee", "paid", t("filters.paidOnly"), v === "paid");
  }
  function morePop() {
    var f = state.filters, html = "";
    html += '<div class="pop-title">' + esc(t("filters.difficulty")) + "</div>";
    DIFFS.forEach(function (d) { html += optCheck("difficulty", d, t("diff." + d), f.difficulty.indexOf(d) >= 0); });
    html += '<div class="pop-title">' + esc(t("filters.format")) + "</div>";
    FORMATS.forEach(function (m) { html += optCheck("format", m, t("fmt." + m), f.format.indexOf(m) >= 0); });
    html += '<div class="pop-title">' + esc(t("filters.team")) + "</div>";
    html += optRadio("team", "", t("common.any"), !f.team);
    html += optRadio("team", "individual", t("team.individual"), f.team === "individual");
    html += optRadio("team", "team", t("team.team"), f.team === "team");
    html += '<div class="pop-title">' + esc(t("filters.region")) + "</div>";
    html += optRadio("region", "", t("common.any"), !f.region);
    html += optRadio("region", "worldwide", t("filters.worldwide"), f.region === "worldwide");
    html += optRadio("region", "restricted", t("region.restricted"), f.region === "restricted");
    html += '<div class="pop-title">' + esc(t("filters.prep")) + "</div>";
    html += optRadio("prep", "", t("common.any"), !f.prep);
    [10, 20, 40].forEach(function (n) { html += optRadio("prep", String(n), t("filters.prepUnder", { n: n }), f.prep === String(n)); });
    html += '<div class="pop-title">' + esc(t("filters.country")) + "</div>";
    var counts = {};
    state.data.forEach(function (c) { if (c.country) counts[c.country] = (counts[c.country] || 0) + 1; });
    Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b, "en"); }).forEach(function (country) {
      if (counts[country] >= 5) html += optCheck("countries", country, country, f.countries.indexOf(country) >= 0, counts[country]);
    });
    return html;
  }

  function filterBarHTML() {
    var n = activeCounts();
    return '<div class="filter-bar" id="filter-bar">' +
      filterWrap("category", t("filters.category"), categoryPop(), n.category) +
      filterWrap("eligibility", t("filters.eligibility"), gradePop(), n.eligibility) +
      filterWrap("deadline", t("filters.deadline"), deadlinePop(), n.deadline) +
      filterWrap("fee", t("filters.fee"), feePop(), n.fee, "pop-right") +
      filterWrap("more", t("filters.more"), morePop(), n.more, "pop-right") +
      "</div>";
  }

  function rowHTML(c) {
    var dl = deadlineOf(c);
    var elig = eligibilityOf(c);
    var sub = [c.organiser, c.country].filter(Boolean).join(" \u00b7 ");
    var prize = c.prizeLabel || "\u2014";
    var rowCls = "row" + (dl.state === "closed" ? " is-closed" : "") + (dl.state === "expected" ? " is-expected" : "") + (dl.state === "rolling" ? " is-rolling" : "") + (elig && elig.verdict === "eligible" ? " is-fit" : "");
    return '<article class="' + rowCls + '" data-id="' + esc(c.id) + '" tabindex="0" role="link" aria-label="' + esc(c.name) + '">' +
      '<span class="row-logo" aria-hidden="true">' + esc(initials(c)) + "</span>" +
      '<div class="row-main">' +
      '<div class="row-title">' + esc(c.name) + "</div>" +
      (sub ? '<div class="row-sub">' + esc(sub) + "</div>" : "") +
      '<div class="row-pills"><span class="pill">' + esc(t("subject." + c.subjects[0])) + "</span>" +
      '<span class="pill">' + esc(t("fmt." + c.format)) + "</span></div>" +
      "</div>" +
      '<div class="row-side"><span class="row-prize">' + esc(prize) + "</span>" +
      '<span class="row-dead ' + ("is-" + dl.state) + '"><span class="dot"></span>' + esc(deadlineLabel(c)) + "</span>" +
      (elig && elig.verdict === "eligible" ? '<span class="row-fit">' + icon("check") + esc(t("elig.eligible")) + "</span>" : "") + "</div>" +
      "</article>";
  }
  function rowsHTML(list) {
    return list.map(rowHTML).join("");
  }
  function emptyHTML() {
    return '<div class="empty">' + icon("search") +
      '<p class="empty-title">' + esc(t("results.none")) + "</p>" +
      '<p class="empty-text">' + esc(t("results.noneHint")) + "</p>" +
      '<button class="btn" type="button" data-act="clear-filters">' + esc(t("results.clear")) + "</button></div>";
  }

  function countHTML(key, n) {
    var marker = "\u0001";
    var txt = t(key, { n: marker });
    var i = txt.indexOf(marker);
    if (i < 0) return esc(txt);
    return esc(txt.slice(0, i)) + "<strong>" + n + "</strong>" + esc(txt.slice(i + 1));
  }

  function refreshBrowse() {
    var list = results();
    var visible = list.slice(0, state.shown);
    var countEl = document.getElementById("results-count");
    var showEl = document.getElementById("results-showing");
    var listEl = document.getElementById("list");
    var loadEl = document.getElementById("load-more");
    if (!listEl) return;
    if (countEl) {
      countEl.innerHTML = countHTML("results.count", list.length);
    }
    if (showEl) showEl.textContent = list.length > state.shown ? t("results.showing", { shown: state.shown, total: list.length }) : "";
    listEl.innerHTML = visible.length ? rowsHTML(visible) : emptyHTML();
    if (loadEl) {
      loadEl.parentNode.hidden = !(list.length > state.shown);
      loadEl.textContent = t("results.loadMore");
    }
    var reco = document.getElementById("reco-area");
    if (reco) reco.innerHTML = recommendationHTML();
    renderChips();
    updateFilterButtons();
    scheduleShare();
    updateShareButton();
  }

  function renderChips() {
    var el = document.getElementById("chips-row");
    if (!el) return;
    var chips = chipsList();
    if (!chips.length) { el.innerHTML = ""; el.hidden = true; return; }
    el.hidden = false;
    var html = "";
    chips.forEach(function (c) {
      html += '<span class="chip">' + esc(c.label) +
        '<button class="chip-x" type="button" data-act="chip-remove" data-chip="' + esc(c.id) + '" aria-label="' + esc(t("common.close")) + '">' + icon("close") + "</button></span>";
    });
    html += '<button class="chip-clear" type="button" data-act="clear-filters">' + esc(t("results.clear")) + "</button>";
    el.innerHTML = html;
  }

  function updateFilterButtons() {
    var counts = activeCounts();
    ["category", "eligibility", "deadline", "fee", "more"].forEach(function (key) {
      var btn = document.querySelector('.fbtn[data-pop="' + key + '"]');
      if (!btn) return;
      var badge = btn.querySelector(".fcount");
      var n = counts[key];
      if (badge) {
        badge.textContent = n;
        if (n) badge.removeAttribute("hidden"); else badge.setAttribute("hidden", "");
      }
      if (n) btn.classList.add("is-active"); else btn.classList.remove("is-active");
    });
  }

  function syncFilterInputs() {
    var f = state.filters;
    document.querySelectorAll('.filter-pop input[data-scope="subjects"]').forEach(function (i) {
      i.checked = f.subjects.indexOf(i.value) >= 0;
    });
    document.querySelectorAll('.filter-pop input[data-scope="difficulty"]').forEach(function (i) {
      i.checked = f.difficulty.indexOf(i.value) >= 0;
    });
    document.querySelectorAll('.filter-pop input[data-scope="format"]').forEach(function (i) {
      i.checked = f.format.indexOf(i.value) >= 0;
    });
    document.querySelectorAll('.filter-pop input[data-scope="grade"]').forEach(function (i) {
      i.checked = f.grade === i.value;
    });
    document.querySelectorAll('.filter-pop input[data-scope="eligible"]').forEach(function (i) {
      i.checked = f.eligibleOnly;
    });
    document.querySelectorAll('.filter-pop input[data-scope="deadline"]').forEach(function (i) {
      i.checked = f.deadline === i.value;
    });
    document.querySelectorAll('.filter-pop input[data-scope="fee"]').forEach(function (i) {
      i.checked = f.fee === i.value;
    });
    document.querySelectorAll('.filter-pop input[data-scope="team"]').forEach(function (i) {
      i.checked = f.team === i.value;
    });
    document.querySelectorAll('.filter-pop input[data-scope="region"]').forEach(function (i) {
      i.checked = f.region === i.value;
    });
    document.querySelectorAll('.filter-pop input[data-scope="prep"]').forEach(function (i) {
      i.checked = f.prep === i.value;
    });
    document.querySelectorAll('.filter-pop input[data-scope="countries"]').forEach(function (i) {
      i.checked = f.countries.indexOf(i.value) >= 0;
    });
  }

  function browseHTML() {
    var total = state.data.length;
    var subjects = {};
    state.data.forEach(function (c) { c.subjects.forEach(function (s) { subjects[s] = 1; }); });
    var open = state.data.filter(function (c) { var d = deadlineOf(c); return d.state === "soon" || d.state === "open"; }).length;
    return '<div class="wrap page" id="browse-page">' +
      '<section class="hero">' +
      '<h1 class="hero-title">' + esc(t("hero.h1")) + "</h1>" +
      '<p class="hero-sub">' + esc(t("hero.sub")) + "</p>" +
      '<div class="search" role="search">' + icon("search") +
      '<input id="search-input" class="search-input" type="search" autocomplete="off" spellcheck="false" placeholder="' + esc(t("hero.searchPlaceholder")) + '" aria-label="' + esc(t("hero.searchPlaceholder")) + '" value="' + esc(state.q) + '">' +
      '<kbd class="kbd">/</kbd></div>' +
      filterBarHTML() +
      '<div id="profile-area">' + profileSummaryHTML() + "</div>" +
      '<div class="chips-row" id="chips-row" hidden></div>' +
      '<div id="reco-area">' + recommendationHTML() + "</div>" +
      '<div class="results-head">' +
      '<div><span class="results-count" id="results-count" aria-live="polite"></span><span class="results-showing" id="results-showing"></span></div>' +
      '<div class="results-tools">' +
      '<button class="btn btn-sm share-btn" type="button" id="share-link" data-act="copy-link" hidden>' + icon("arrow-up-right") + "<span>" + esc(t("share.link")) + "</span></button>" +
      '<label class="sort"><span>' + esc(t("sort.label")) + '</span><select class="sort-select" id="sort">' +
      '<option value="deadline"' + (state.sort === "deadline" ? " selected" : "") + ">" + esc(t("sort.deadline")) + "</option>" +
      '<option value="deadlineLate"' + (state.sort === "deadlineLate" ? " selected" : "") + ">" + esc(t("sort.deadlineLate")) + "</option>" +
      '<option value="name"' + (state.sort === "name" ? " selected" : "") + ">" + esc(t("sort.name")) + "</option>" +
      '<option value="difficulty"' + (state.sort === "difficulty" ? " selected" : "") + ">" + esc(t("sort.difficulty")) + "</option>" +
      '<option value="verified"' + (state.sort === "verified" ? " selected" : "") + ">" + esc(t("sort.verified")) + "</option>" +
      "</select></label></div></div>" +
      '<div class="list" id="list"></div>' +
      '<div class="load-more-wrap"><button class="btn" type="button" id="load-more" data-act="load-more">' + esc(t("results.loadMore")) + "</button></div>" +
      "</section></div>";
  }

  /* ---------------- calendar ---------------- */
  function renderCalendar() {
    var now = new Date();
    if (!state.cal.y) { state.cal.y = now.getFullYear(); state.cal.m = now.getMonth(); }
    var y = state.cal.y, m = state.cal.m;
    var byDate = {};
    var tba = [];
    var expected = [];
    state.data.forEach(function (c) {
      var st = deadlineOf(c).state;
      if (st !== "confirmed" && st !== "open" && st !== "soon" && st !== "closed") {
        if (st === "expected") expected.push(c); else tba.push(c);
        return;
      }
      if (!c.registrationDeadline) { tba.push(c); return; }
      (byDate[c.registrationDeadline] = byDate[c.registrationDeadline] || []).push(c);
    });
    var first = new Date(Date.UTC(y, m, 1));
    var startDow = (first.getUTCDay() + 6) % 7;
    var daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    var prevDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var todayIso = window.WCCore ? window.WCCore.todayISO() : new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
    var cells = [];
    for (var i = 0; i < startDow; i++) {
      var dnum = prevDays - startDow + 1 + i;
      var dt = new Date(Date.UTC(y, m - 1, dnum));
      cells.push({ iso: dt.toISOString().slice(0, 10), day: dnum, out: true });
    }
    for (var d = 1; d <= daysInMonth; d++) {
      var iso = new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
      cells.push({ iso: iso, day: d, out: false });
    }
    while (cells.length % 7 !== 0) {
      var n = cells.length - startDow - daysInMonth + 1;
      var dt2 = new Date(Date.UTC(y, m + 1, n));
      cells.push({ iso: dt2.toISOString().slice(0, 10), day: n, out: true });
    }
    var dow = [];
    for (var wi = 0; wi < 7; wi++) {
      dow.push(new Date(Date.UTC(2024, 0, 1 + wi)).toLocaleDateString(locale(), { weekday: "short", timeZone: "UTC" }));
    }
    var html = '<div class="wrap page">' +
      '<div class="page-head"><h1 class="page-title">' + esc(t("calendar.title")) + "</h1>" +
      '<p class="page-sub">' + esc(t("calendar.subtitle")) + "</p></div>" +
      '<div class="cal-toolbar"><span class="cal-month">' + esc(fmtMonth(y, m)) + "</span>" +
      '<div class="cal-nav">' +
      '<button class="btn btn-sm" type="button" data-act="cal-today">' + esc(t("calendar.today")) + "</button>" +
      '<button class="btn btn-sm" type="button" data-act="cal-prev" aria-label="' + esc(t("calendar.prev")) + '">' + icon("chevron-left") + "</button>" +
      '<button class="btn btn-sm" type="button" data-act="cal-next" aria-label="' + esc(t("calendar.next")) + '">' + icon("chevron-right") + "</button>" +
      "</div></div>" +
      '<div class="cal-wrap"><div class="cal-dow">' + dow.map(function (x) { return "<span>" + esc(x) + "</span>"; }).join("") + "</div>" +
      '<div class="cal-grid">';
    cells.forEach(function (c) {
      var evs = byDate[c.iso] || [];
      var cls = "cal-day" + (c.out ? " out" : "") + (c.iso === todayIso ? " today" : "") + (evs.length ? " has-ev" : "") + (state.cal.sel === c.iso ? " sel" : "");
      html += '<button class="' + cls + '" type="button" data-act="cal-day" data-date="' + c.iso + '">' +
        '<span class="dnum">' + c.day + "</span>" +
        (evs.length ? '<span class="cal-dots">' + evs.slice(0, 3).map(function () { return '<span class="cdot"></span>'; }).join("") + "</span>" : "") +
        "</button>";
    });
    html += "</div></div>";
    var monthEvents = [];
    for (var key in byDate) {
      if (Object.prototype.hasOwnProperty.call(byDate, key) && key.slice(0, 7) === y + "-" + (m + 1 < 10 ? "0" : "") + (m + 1)) monthEvents.push(key);
    }
    monthEvents.sort();
    var listed = [];
    if (state.cal.sel) {
      listed = (byDate[state.cal.sel] || []).slice();
    } else {
      monthEvents.forEach(function (iso) { listed = listed.concat(byDate[iso]); });
    }
    var head = state.cal.sel ? t("calendar.dayEvents", { date: fmtDateLong(state.cal.sel) }) : fmtMonth(y, m);
    html += '<div class="event-list"><div class="event-head">' + esc(head) + "</div>";
    if (!listed.length) {
      html += '<div class="empty" style="border:0;padding:26px 16px"><p class="empty-text">' + esc(t("calendar.noEvents")) + "</p></div>";
    } else {
      listed.forEach(function (c) {
        html += '<button class="event-row" type="button" data-act="open-row" data-id="' + esc(c.id) + '">' +
          '<span class="event-date">' + esc(fmtDate(c.registrationDeadline)) + "</span>" +
          '<span class="event-name">' + esc(c.name) + "</span>" +
          '<span class="event-dot row-dead is-' + deadlineOf(c).state + '"><span class="dot"></span></span>' +
          "</button>";
      });
    }
    html += "</div>";
    if (expected.length) {
      html += '<div class="tba-section"><p class="tba-title">' + esc(t("calendar.expected")) + "</p>" +
        '<p class="tba-sub">' + esc(t("calendar.expectedSub")) + '</p><div class="tba-list">';
      expected.forEach(function (c) {
        html += '<button class="tba-pill" type="button" data-act="open-row" data-id="' + esc(c.id) + '">' + esc(c.name) +
          (c.deadlineWindow ? ' <span class="tba-window">' + esc(c.deadlineWindow) + "</span>" : "") + "</button>";
      });
      html += "</div></div>";
    }
    if (tba.length) {
      html += '<div class="tba-section"><p class="tba-title">' + esc(t("calendar.undated")) + "</p>" +
        '<p class="tba-sub">' + esc(t("calendar.undatedSub")) + '</p><div class="tba-list">';
      tba.forEach(function (c) {
        html += '<button class="tba-pill" type="button" data-act="open-row" data-id="' + esc(c.id) + '">' + esc(c.name) + "</button>";
      });
      html += "</div></div>";
    }
    html += "</div>";
    view.innerHTML = html;
  }

  /* ---------------- stats ---------------- */
  function barRows(map, order) {
    var max = 1;
    var entries = order ? order.map(function (k) { return [k, map[k] || 0]; }) : Object.keys(map).map(function (k) { return [k, map[k]]; });
    entries.forEach(function (e) { if (e[1] > max) max = e[1]; });
    return entries.map(function (e) {
      var w = Math.round((e[1] / max) * 100);
      return '<div class="bar-row"><span class="bar-label">' + esc(e[0]) + '</span><span class="bar-track"><span class="bar-fill" style="width:' + w + '%"></span></span><span class="bar-val">' + e[1] + "</span></div>";
    }).join("");
  }
  function renderStats() {
    var total = state.data.length;
    var open = state.data.filter(function (c) { var d = deadlineOf(c); return d.state === "open" || d.state === "soon"; }).length;
    var soon = state.data.filter(function (c) { return deadlineOf(c).state === "soon"; }).length;
    var expected = state.data.filter(function (c) { return deadlineOf(c).state === "expected"; }).length;
    var tba = state.data.filter(function (c) { var d = deadlineOf(c); return d.state === "tba" || d.state === "rolling"; }).length;
    var subj = {}, diff = {}, fmt = {}, region = {}, countries = {};
    state.data.forEach(function (c) {
      c.subjects.forEach(function (s) { subj[t("subject." + s)] = (subj[t("subject." + s)] || 0) + 1; });
      diff[t("diff." + c.difficulty)] = (diff[t("diff." + c.difficulty)] || 0) + 1;
      fmt[t("fmt." + c.format)] = (fmt[t("fmt." + c.format)] || 0) + 1;
      var rn = c.region === "worldwide" ? t("region.worldwide") : t("region.restricted");
      region[rn] = (region[rn] || 0) + 1;
      if (c.country) countries[c.country] = (countries[c.country] || 0) + 1;
    });
    var subjOrder = Object.keys(subj).sort(function (a, b) { return subj[b] - subj[a]; });
    var countryOrder = Object.keys(countries).sort(function (a, b) { return countries[b] - countries[a]; }).slice(0, 10);
    var html = '<div class="wrap page">' +
      '<div class="page-head"><h1 class="page-title">' + esc(t("stats.title")) + "</h1>" +
      '<p class="page-sub">' + esc(t("stats.subtitle")) + "</p></div>" +
      '<div class="stat-cards">' +
      '<div class="stat-card"><div class="stat-num">' + total + '</div><div class="stat-label">' + esc(t("stats.total")) + "</div></div>" +
      '<div class="stat-card"><div class="stat-num">' + open + '</div><div class="stat-label">' + esc(t("stats.accepting")) + "</div></div>" +
      '<div class="stat-card"><div class="stat-num">' + soon + '</div><div class="stat-label">' + esc(t("stats.soon")) + "</div></div>" +
      (expected ? '<div class="stat-card"><div class="stat-num">' + expected + '</div><div class="stat-label">' + esc(t("stats.expected")) + "</div></div>" : "") +
      '<div class="stat-card"><div class="stat-num">' + tba + '</div><div class="stat-label">' + esc(t("stats.tba")) + "</div></div>" +
      "</div>" +
      '<div class="stat-grid">' +
      '<div class="panel-card"><div class="panel-title">' + esc(t("stats.bySubject")) + '</div><div class="bars">' + barRows(subj, subjOrder) + "</div></div>" +
      '<div class="panel-card"><div class="panel-title">' + esc(t("stats.byDifficulty")) + '</div><div class="bars">' + barRows(diff, DIFFS.map(function (d) { return t("diff." + d); })) + "</div></div>" +
      '<div class="panel-card"><div class="panel-title">' + esc(t("stats.byFormat")) + '</div><div class="bars">' + barRows(fmt, FORMATS.map(function (m) { return t("fmt." + m); })) + "</div></div>" +
      '<div class="panel-card"><div class="panel-title">' + esc(t("stats.byRegion")) + '</div><div class="bars">' + barRows(region) + "</div></div>" +
      '<div class="panel-card"><div class="panel-title">' + esc(t("stats.topCountries")) + '</div><div class="country-list">' +
      countryOrder.map(function (c) { return '<span class="country-pill">' + esc(c) + "<span>" + countries[c] + "</span></span>"; }).join("") +
      "</div></div></div></div>";
    view.innerHTML = html;
  }

  /* ---------------- saved ---------------- */
  function nextSavedDeadline(items) {
    var best = null;
    items.forEach(function (it) {
      var c = state.byId[it.id];
      if (!c) return;
      var d = deadlineOf(c);
      if ((d.state === "open" || d.state === "soon") && c.registrationDeadline) {
        if (!best || c.registrationDeadline < best.registrationDeadline) best = c;
      }
    });
    return best;
  }
  function savedRowHTML(it) {
    var c = state.byId[it.id];
    if (!c) return "";
    var statusOpts = SAVED_STATUS.map(function (s) {
      return '<option value="' + s + '"' + (it.status === s ? " selected" : "") + ">" + esc(t("saved.status." + s)) + "</option>";
    }).join("");
    return '<div class="saved-item" data-saved-id="' + esc(c.id) + '">' + rowHTML(c) +
      '<div class="saved-controls">' +
      '<label class="saved-field"><span>' + esc(t("saved.statusLabel")) + "</span>" +
      '<select class="select" data-saved-status data-id="' + esc(c.id) + '">' + statusOpts + "</select></label>" +
      '<label class="saved-field saved-notes-field"><span>' + esc(t("saved.notes")) + "</span>" +
      '<input class="input" type="text" maxlength="240" data-saved-notes data-id="' + esc(c.id) + '" value="' + esc(it.notes) + '" placeholder="' + esc(t("saved.notesPlaceholder")) + '"></label>' +
      '<button class="btn btn-sm saved-remove" type="button" data-act="saved-remove" data-id="' + esc(c.id) + '">' + icon("close") + "<span>" + esc(t("saved.remove")) + "</span></button>" +
      "</div></div>";
  }
  function printMeta() {
    return '<p class="print-meta">' + esc(t("print.date", { date: fmtDate(window.WCCore ? window.WCCore.todayISO() : "") })) + "</p>";
  }
  function renderSaved() {
    var list = state.saved.map(function (s) { return state.byId[s.id]; }).filter(Boolean);
    var html = '<div class="wrap page"><div class="page-head"><h1 class="page-title">' + esc(t("saved.title")) + "</h1>" +
      '<p class="page-sub">' + esc(t("saved.subtitle")) + "</p>" + printMeta() + "</div>";
    if (!list.length) {
      html += '<div class="empty" style="margin-top:24px">' + icon("bookmark") +
        '<p class="empty-title">' + esc(t("saved.empty")) + "</p>" +
        '<a class="btn" href="#/">' + esc(t("saved.emptyCta")) + "</a></div>";
    } else {
      var evCount = 0;
      list.forEach(function (c) { if (icsEventFor(c)) evCount++; });
      var skipped = list.length - evCount;
      html += '<div class="results-head"><span class="results-count">' + countHTML("saved.count", list.length) + "</span>" +
        '<div class="saved-tools">' +
        '<button class="btn btn-sm" type="button" data-act="ics-saved"' + (evCount ? "" : " disabled") + ">" + icon("calendar") + "<span>" + esc(t("ics.downloadAll")) + "</span></button>" +
        '<button class="btn btn-sm" type="button" data-act="saved-export">' + icon("download") + "<span>" + esc(t("saved.export")) + "</span></button>" +
        '<button class="btn btn-sm" type="button" data-act="saved-import">' + icon("upload") + "<span>" + esc(t("saved.import")) + "</span></button>" +
        '<input id="saved-import-file" type="file" accept="application/json,.json" hidden>' +
        "</div></div>";
      html += '<p class="saved-note">' + esc(evCount ? t("ics.savedNote", { n: evCount, skipped: skipped }) : t("ics.none")) + "</p>";
      SAVED_STATUS.forEach(function (status) {
        var items = state.saved.filter(function (s) { return s.status === status && state.byId[s.id]; });
        if (!items.length) return;
        var next = nextSavedDeadline(items);
        html += '<section class="saved-group"><div class="saved-group-head"><h2 class="saved-group-title">' + esc(t("saved.status." + status)) +
          '<span class="saved-group-count">' + items.length + "</span></h2>" +
          '<span class="saved-group-next">' + esc(next ? t("saved.nextDeadline", { date: fmtDate(next.registrationDeadline) }) : t("saved.noDeadline")) + "</span></div>";
        html += items.map(savedRowHTML).join("");
        html += "</section>";
      });
    }
    html += "</div>";
    view.innerHTML = html;
  }

  function exportSaved() {
    var payload = { version: 2, exportedAt: new Date().toISOString(), saved: state.saved };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = "eventcompass-saved.json";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast(t("saved.exported", { n: state.saved.length }));
  }
  function importSavedFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try { parsed = JSON.parse(String(reader.result)); } catch (e) { showToast(t("saved.importError")); return; }
      var raw = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.saved) ? parsed.saved : null);
      if (!raw) { showToast(t("saved.importError")); return; }
      var added = 0, merged = 0, unknown = 0;
      raw.forEach(function (x) {
        var it = normalizeSavedItem(x);
        if (!it || !state.byId[it.id]) { unknown++; return; }
        var existing = savedItem(it.id);
        if (!existing) { state.saved.push(it); added++; return; }
        if (!it.updatedAt || !existing.updatedAt || it.updatedAt >= existing.updatedAt) {
          existing.status = it.status;
          existing.notes = it.notes;
          existing.updatedAt = it.updatedAt || existing.updatedAt;
        }
        merged++;
      });
      persistSaved();
      renderSaved();
      showToast(t("saved.importNote", { n: added, merged: merged, skipped: unknown }));
    };
    reader.onerror = function () { showToast(t("saved.importError")); };
    reader.readAsText(file);
  }

  /* ---------------- compare ---------------- */
  function renderCompare() {
    var list = state.compare.map(function (id) { return state.byId[id]; }).filter(Boolean);
    var html = '<div class="wrap page"><div class="page-head"><h1 class="page-title">' + esc(t("compare.title")) + "</h1>" +
      '<p class="page-sub">' + esc(t("compare.subtitle")) + "</p>" + printMeta() + "</div>";
    if (list.length < 2) {
      html += '<div class="empty compare-empty">' + icon("columns") +
        '<p class="empty-title">' + esc(t("compare.empty")) + "</p>" +
        '<p class="empty-text">' + esc(t("compare.emptyHint")) + "</p>" +
        '<a class="btn" href="#/">' + esc(t("nav.browse")) + "</a></div></div>";
      view.innerHTML = html;
      return;
    }
    var fits = {}, bestId = null;
    if (state.profile && window.WCCore) {
      list.forEach(function (c) { fits[c.id] = window.WCCore.fitScore(state.profile, c, window.WCCore.todayISO()); });
      var top = list.filter(function (c) { return fits[c.id] === Math.max.apply(null, list.map(function (x) { return fits[x.id]; })); });
      if (top.length === 1 && fits[top[0].id] > 0) bestId = top[0].id;
    }
    var rows = [];
    if (state.profile) rows.push(["compare.eligibility", function (c) {
      var e = eligibilityOf(c);
      if (!e) return "\u2014";
      return e.verdict === "eligible" ? t("elig.eligible") : e.verdict === "not-eligible" ? t("elig.notEligible") : t("elig.check");
    }]);
    rows = rows.concat([
      ["compare.subject", function (c) { return c.subjects.map(function (s) { return t("subject." + s); }).join(", "); }],
      ["compare.difficulty", function (c) { return t("diff." + c.difficulty); }],
      ["compare.format", function (c) { return t("fmt." + c.format); }],
      ["compare.team", function (c) { return t("team." + c.team) + (c.teamSize ? " \u00b7 " + c.teamSize : ""); }],
      ["compare.ages", function (c) { return c.ageMin != null && c.ageMax != null ? t("grade.ageBand", { a: c.ageMin, b: c.ageMax }) : t("common.any"); }],
      ["compare.region", function (c) { return c.region === "worldwide" ? t("region.worldwide") : t("region.restricted"); }],
      ["compare.totalCost", function (c) { return money(c); }, true],
      ["compare.deadline", function (c) { return deadlineLabel(c); }, true],
      ["compare.prizes", function (c) { return c.prizes || "\u2014"; }],
      ["compare.rounds", function (c) { return c.rounds || "\u2014"; }],
      ["compare.prep", function (c) { return c.prepHours != null ? t("detail.prepHours", { n: c.prepHours }) : "\u2014"; }]
    ]);
    if (state.profile) rows.push(["compare.fit", function (c) { return t("compare.fitValue", { n: fits[c.id] || 0 }); }, true, true]);
    html += '<div class="compare-wrap"><table class="compare-table"><thead><tr><th class="cmp-label"></th>';
    list.forEach(function (c) {
      html += '<th class="cmp-col' + (bestId === c.id ? " is-best" : "") + '">' + esc(c.name) +
        (bestId === c.id ? '<span class="best-tag">' + esc(t("compare.bestValue")) + "</span>" : "") +
        '<button class="cmp-remove" type="button" data-act="compare-remove" data-id="' + esc(c.id) + '">' + esc(t("compare.remove")) + "</button></th>";
    });
    html += "</tr></thead><tbody>";
    rows.forEach(function (r) {
      html += '<tr><th class="cmp-label">' + esc(t(r[0])) + "</th>";
      list.forEach(function (c) {
        html += '<td class="cmp-val' + (r[2] ? " mono" : "") + (r[3] && bestId === c.id ? " is-best" : "") + '">' + esc(r[1](c)) + "</td>";
      });
      html += "</tr>";
    });
    html += '<tr><th class="cmp-label">' + esc(t("compare.website")) + "</th>";
    list.forEach(function (c) {
      html += '<td class="cmp-val"><a class="d-link" href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(t("detail.official")) + icon("external") + "</a></td>";
    });
    html += "</tr></tbody></table></div></div>";
    view.innerHTML = html;
  }

  /* ---------------- drawer ---------------- */
  function drawerBadges(c) {
    var b = c.subjects.map(function (s) { return '<span class="pill">' + esc(t("subject." + s)) + "</span>"; });
    b.push('<span class="pill">' + esc(t("diff." + c.difficulty)) + "</span>");
    b.push('<span class="pill">' + esc(t("fmt." + c.format)) + "</span>");
    b.push('<span class="pill">' + esc(c.region === "worldwide" ? t("region.worldwide") : t("region.restricted")) + "</span>");
    return b.join("");
  }
  function fact(label, value, mono) {
    return '<div class="d-fact"><dt>' + esc(label) + '</dt><dd' + (mono ? ' class="mono"' : "") + ">" + esc(value) + "</dd></div>";
  }
  function renderDrawer() {
    var c = state.drawerId ? state.byId[state.drawerId] : null;
    var host = document.getElementById("drawer-content");
    if (!host) return;
    if (!c) { host.innerHTML = ""; return; }
    var dl = deadlineOf(c);
    var dates = "";
    var reg;
    if (c.registrationDeadline && (dl.state === "open" || dl.state === "soon" || dl.state === "closed")) reg = fmtDate(c.registrationDeadline);
    else if (dl.state === "expected") reg = t("status.expectedWindow", { window: c.deadlineWindow || t("status.expected") });
    else if (dl.state === "rolling") reg = t("status.rolling");
    else reg = t("row.tba");
    dates += fact(t("detail.regDeadline"), reg, true);
    if (c.registrationNote) dates += '<div class="d-fact d-fact-note"><dd>' + esc(c.registrationNote) + "</dd></div>";
    if (c.eventDate) dates += fact(t("detail.eventDate"), fmtDate(c.eventDate), true);
    if (c.resultsDate) dates += fact(t("detail.resultsDate"), fmtDate(c.resultsDate), true);
    var papers = c.pastPapers.length ? c.pastPapers.map(function (p) {
      return '<a class="d-link" href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(p.label || "Past papers") + icon("external") + "</a>";
    }).join("") : "";
    var related = state.data.filter(function (x) {
      return x.id !== c.id && x.subjects.some(function (s) { return c.subjects.indexOf(s) >= 0; });
    }).slice(0, 3);
    var age = c.ageMin != null && c.ageMax != null ? t("grade.ageBand", { a: c.ageMin, b: c.ageMax }) : (c.ageMin != null ? String(c.ageMin) + "+" : (c.ageMax != null ? "\u2264" + c.ageMax : t("common.any")));
    var saved = isSaved(c.id);
    var compared = state.compare.indexOf(c.id) >= 0;
    host.innerHTML =
      '<div class="drawer-head"><span class="drawer-head-label">' + esc(t("nav.browse")) + "</span>" +
      '<button class="icon-btn drawer-close" type="button" data-act="drawer-close" aria-label="' + esc(t("common.close")) + '">' + icon("close") + "</button></div>" +
      '<div class="drawer-body">' +
      '<h2 class="drawer-title" id="drawer-title">' + esc(c.name) + "</h2>" +
      '<p class="drawer-org">' + esc([c.organiser, c.country].filter(Boolean).join(" \u00b7 ")) + "</p>" +
      '<div class="drawer-badges">' + drawerBadges(c) + "</div>" +
      '<div class="drawer-actions">' +
      '<a class="btn btn-primary" href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(t("detail.official")) + icon("arrow-up-right") + "</a>" +
      '<button class="btn" type="button" data-act="drawer-save" data-id="' + esc(c.id) + '" aria-pressed="' + (saved ? "true" : "false") + '">' + icon("bookmark") + "<span>" + esc(saved ? t("detail.saved") : t("detail.save")) + "</span></button>" +
      '<button class="btn" type="button" data-act="drawer-compare" data-id="' + esc(c.id) + '" aria-pressed="' + (compared ? "true" : "false") + '">' + icon("columns") + "<span>" + esc(compared ? t("detail.addedCompare") : t("detail.addCompare")) + "</span></button>" +
      '<button class="btn" type="button" data-act="ics-one" data-id="' + esc(c.id) + '"' + (icsEventFor(c) ? "" : ' disabled title="' + esc(t("ics.unavailable")) + '"') + ">" + icon("calendar") + "<span>" + esc(t("ics.add")) + "</span></button>" +
      "</div>" +
      eligibilityHTML(c) +
      (c.description ? '<div class="d-section"><h3 class="d-section-title">' + esc(t("detail.about")) + '</h3><p class="d-text">' + esc(c.description) + "</p></div>" : "") +
      '<div class="d-section"><h3 class="d-section-title">' + esc(t("detail.eligibility")) + "</h3><dl class=\"d-facts\">" +
      fact(t("detail.age"), age) +
      fact(t("detail.entry"), t("team." + c.team) + (c.teamSize ? " \u00b7 " + c.teamSize : "")) +
      fact(t("detail.regionNote"), c.region === "worldwide" ? t("region.worldwide") : (c.regionNote || t("region.restricted"))) +
      "</dl></div>" +
      '<div class="d-section"><h3 class="d-section-title">' + esc(t("detail.rounds")) + "</h3>" +
      '<p class="d-text">' + esc(c.rounds || "\u2014") + "</p>" +
      (c.syllabus ? '<p class="d-text" style="margin-top:8px">' + esc(t("detail.syllabus")) + ": " + esc(c.syllabus) + "</p>" : "") +
      "</div>" +
      '<div class="d-section"><h3 class="d-section-title">' + esc(t("detail.prizes")) + '</h3><p class="d-text">' + esc(c.prizes || "\u2014") + "</p></div>" +
      '<div class="d-section"><h3 class="d-section-title">' + esc(t("detail.dates")) + '</h3><dl class="d-facts">' + dates + "</dl></div>" +
      timelineHTML(c) +
      '<div class="d-section"><h3 class="d-section-title">' + esc(t("detail.fee")) + "</h3><dl class=\"d-facts\">" +
      fact(t("detail.fee"), money(c), true) +
      (c.feeNote ? '<div class="d-fact d-fact-note"><dd>' + esc(c.feeNote) + "</dd></div>" : "") +
      fact(t("detail.prep"), c.prepHours != null ? t("detail.prepHours", { n: c.prepHours }) : "\u2014", true) +
      "</dl></div>" +
      (papers ? '<div class="d-section"><h3 class="d-section-title">' + esc(t("detail.pastPapers")) + '</h3><div class="d-links">' + papers + "</div></div>" : "") +
      '<div class="d-section"><h3 class="d-section-title">' + esc(t("detail.organiser")) + "</h3><dl class=\"d-facts\">" +
      fact(t("detail.organiser"), c.organiser || "\u2014") +
      fact(t("detail.country"), c.country || "\u2014") +
      (c.edition ? fact(t("detail.edition"), c.edition) : "") +
      "</dl></div>" +
      '<div class="d-section"><h3 class="d-section-title">' + esc(t("detail.source")) + '</h3><div class="d-links">' +
      (c.url ? '<a class="d-link" href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(t("detail.official")) + icon("external") + "</a>" : "") +
      (c.sourceUrl ? '<a class="d-link" href="' + esc(c.sourceUrl) + '" target="_blank" rel="noopener">' + esc(t("detail.source")) + icon("external") + "</a>" : "") +
      "</div></div>" +
      (related.length ? '<div class="d-section"><h3 class="d-section-title">' + esc(t("detail.related")) + '</h3><div class="d-links">' +
        related.map(function (x) {
          return '<button class="d-link" type="button" data-act="open-row" data-id="' + esc(x.id) + '"><span>' + esc(x.name) + '</span><span class="d-status is-' + deadlineOf(x).state + '"><span class="dot"></span>' + esc(deadlineLabel(x)) + "</span></button>";
        }).join("") + "</div></div>" : "") +
      (reportLinks(c) ? '<div class="d-section"><h3 class="d-section-title">' + esc(t("detail.report")) + '</h3><div class="d-links">' + reportLinks(c) + "</div></div>" : "") +
      '<div class="d-note">' + esc(t("detail.verified", { date: fmtDate(c.verified) })) + " \u00b7 " + esc(t("detail.report")) + "</div>" +
      "</div>";
  }
  function setPageInert(on) {
    var els = [document.querySelector(".site-header"), document.getElementById("view"), document.querySelector(".site-footer"), document.getElementById("compare-bar")];
    els.forEach(function (el) {
      if (!el) return;
      if (on) { el.setAttribute("inert", ""); el.setAttribute("aria-hidden", "true"); }
      else { el.removeAttribute("inert"); el.removeAttribute("aria-hidden"); }
    });
  }
  function overlaysOpen() {
    var p = document.getElementById("palette");
    return !!(state.drawerId || (p && !p.hidden));
  }
  function syncInert() { setPageInert(overlaysOpen()); }
  function focusables(root) {
    if (!root) return [];
    var sel = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    return Array.prototype.slice.call(root.querySelectorAll(sel)).filter(function (el) {
      return !el.hidden && el.offsetParent !== null;
    });
  }
  function trapTab(e, root) {
    var list = focusables(root);
    if (!list.length) { e.preventDefault(); return; }
    var first = list[0], last = list[list.length - 1];
    if (!root.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function showDrawer(id) {
    if (!state.byId[id]) return;
    state.drawerId = id;
    state.lastFocus = document.activeElement;
    renderDrawer();
    var d = document.getElementById("drawer");
    d.hidden = false;
    document.body.classList.add("drawer-open");
    syncInert();
    var panel = d.querySelector(".drawer-panel");
    if (panel && panel.focus) panel.focus();
    else { var close = d.querySelector(".drawer-close"); if (close) close.focus(); }
  }
  function hideDrawer() {
    var d = document.getElementById("drawer");
    if (!d) return;
    d.hidden = true;
    document.body.classList.remove("drawer-open");
    state.drawerId = null;
    syncInert();
    if (state.lastFocus && state.lastFocus.focus) { try { state.lastFocus.focus(); } catch (e) {} }
  }

  /* ---------------- palette ---------------- */
  function paletteActions() {
    return [
      { key: "browse", label: t("nav.browse"), icon: "search" },
      { key: "calendar", label: t("nav.calendar"), icon: "calendar" },
      { key: "stats", label: t("nav.stats"), icon: "chart" },
      { key: "saved", label: t("nav.saved"), icon: "bookmark" },
      { key: "compare", label: t("nav.compare"), icon: "columns" },
      { key: "theme", label: t("theme.toggle"), icon: "moon" },
      { key: "clear", label: t("results.clear"), icon: "close" }
    ];
  }
  function renderPalette() {
    var q = state.pal.q.trim().toLowerCase();
    var comps = state.data.filter(function (c) {
      if (!q) return deadlineOf(c).state === "soon" || deadlineOf(c).state === "open";
      return haystack(c).toLowerCase().indexOf(q) >= 0;
    });
    comps = sortList(comps).slice(0, 6);
    var acts = paletteActions().filter(function (a) { return !q || a.label.toLowerCase().indexOf(q) >= 0; });
    state.pal.items = [];
    var html = "";
    if (comps.length) {
      html += '<div class="pal-group-title">' + esc(t("palette.competitions")) + "</div>";
      comps.forEach(function (c) {
        var idx = state.pal.items.length;
        state.pal.items.push({ type: "comp", id: c.id });
        html += '<div class="pal-row"><button class="pal-item' + (idx === state.pal.idx ? " sel" : "") + '" type="button" data-act="pal-pick" data-idx="' + idx + '">' +
          '<span class="pal-main"><span class="pal-name">' + esc(c.name) + '</span><span class="pal-sub">' + esc([c.organiser, c.country].filter(Boolean).join(" \u00b7 ")) + "</span></span>" +
          '<span class="pal-meta">' + esc(deadlineLabel(c)) + "</span></button>" +
          '<button class="pal-cmp' + (state.compare.indexOf(c.id) >= 0 ? " is-on" : "") + '" type="button" data-act="pal-compare" data-id="' + esc(c.id) + '" aria-label="' + esc(t("card.compare")) + '" title="' + esc(t("card.compare")) + '">' + icon("columns") + "</button></div>";
      });
    }
    if (acts.length) {
      html += '<div class="pal-group-title">' + esc(t("palette.actions")) + "</div>";
      acts.forEach(function (a) {
        var idx = state.pal.items.length;
        state.pal.items.push({ type: "action", key: a.key });
        html += '<button class="pal-item' + (idx === state.pal.idx ? " sel" : "") + '" type="button" data-act="pal-pick" data-idx="' + idx + '">' +
          icon(a.icon) + '<span class="pal-main"><span class="pal-name">' + esc(a.label) + "</span></span></button>";
      });
    }
    if (!html) html = '<div class="pal-empty">' + esc(t("palette.empty")) + "</div>";
    var res = document.getElementById("palette-results");
    res.innerHTML = html;
    if (state.pal.idx >= state.pal.items.length) state.pal.idx = 0;
    var hint = document.getElementById("palette-hint-text");
    if (hint) hint.textContent = t("palette.hint");
    var input = document.getElementById("palette-input");
    if (input) input.placeholder = t("palette.placeholder");
  }
  function openPalette() {
    state.pal.q = ""; state.pal.idx = 0;
    state.pal.lastFocus = document.activeElement;
    var p = document.getElementById("palette");
    p.hidden = false;
    document.body.classList.add("palette-open");
    var opener = document.getElementById("palette-open");
    if (opener) opener.setAttribute("aria-expanded", "true");
    var input = document.getElementById("palette-input");
    input.value = "";
    renderPalette();
    syncInert();
    input.focus();
  }
  function closePalette() {
    var p = document.getElementById("palette");
    if (!p || p.hidden) return;
    p.hidden = true;
    document.body.classList.remove("palette-open");
    state.pal.open = false;
    var opener = document.getElementById("palette-open");
    if (opener) opener.setAttribute("aria-expanded", "false");
    syncInert();
    var back = state.pal.lastFocus;
    if (back && back.focus && document.contains(back)) { try { back.focus(); } catch (e) {} }
    state.pal.lastFocus = null;
  }
  function paletteMove(delta) {
    var n = state.pal.items.length;
    if (!n) return;
    state.pal.idx = (state.pal.idx + delta + n) % n;
    renderPalette();
    var sel = document.querySelector(".pal-item.sel");
    if (sel) sel.scrollIntoView({ block: "nearest" });
  }
  function paletteActivate() {
    var item = state.pal.items[state.pal.idx];
    if (!item) return;
    closePalette();
    if (item.type === "comp") { openDrawerByHash(item.id); return; }
    var k = item.key;
    if (k === "browse") { location.hash = "#/"; }
    else if (k === "calendar") { location.hash = "#/calendar"; }
    else if (k === "stats") { location.hash = "#/stats"; }
    else if (k === "saved") { location.hash = "#/saved"; }
    else if (k === "compare") { location.hash = "#/compare"; }
    else if (k === "theme") { setTheme(state.theme === "dark" ? "light" : "dark"); }
    else if (k === "clear") { clearFilters(); }
  }

  /* ---------------- navigation ---------------- */
  var defFilters = function () { return { subjects: [], difficulty: [], format: [], team: "", region: "", fee: "", deadline: "", grade: "", prep: "", countries: [], eligibleOnly: false }; };
  var SORTS = ["deadline", "deadlineLate", "name", "difficulty", "verified"];

  function parseHash() {
    var raw = (location.hash || "").replace(/^#/, "");
    var qm = raw.indexOf("?");
    var h = qm >= 0 ? raw.slice(0, qm) : raw;
    var params = window.WCCore ? window.WCCore.parseShare(qm >= 0 ? raw.slice(qm) : "") : {};
    if (h.indexOf("/c/") === 0) return { name: "detail", id: decodeURIComponent(h.slice(3)), params: params };
    if (h === "/calendar") return { name: "calendar", id: null, params: params };
    if (h === "/stats") return { name: "stats", id: null, params: params };
    if (h === "/saved") return { name: "saved", id: null, params: params };
    if (h === "/compare") return { name: "compare", id: null, params: params };
    return { name: "browse", id: null, params: params };
  }

  function applyShare(params) {
    var f = defFilters();
    if (params && params.q) state.q = String(params.q).slice(0, 120); else state.q = "";
    if (params && SORTS.indexOf(params.sort) >= 0) state.sort = params.sort; else state.sort = "deadline";
    if (params) {
      if (Array.isArray(params.subject)) f.subjects = params.subject.filter(function (s) { return SUBJECTS.indexOf(s) >= 0; });
      if (Array.isArray(params.difficulty)) f.difficulty = params.difficulty.filter(function (s) { return DIFFS.indexOf(s) >= 0; });
      if (Array.isArray(params.format)) f.format = params.format.filter(function (s) { return FORMATS.indexOf(s) >= 0; });
      if (Array.isArray(params.country)) f.countries = params.country.filter(Boolean);
      if (["individual", "team"].indexOf(params.team) >= 0) f.team = params.team;
      if (["worldwide", "restricted"].indexOf(params.region) >= 0) f.region = params.region;
      if (["free", "paid"].indexOf(params.fee) >= 0) f.fee = params.fee;
      if (["open", "soon", "year", "expected", "rolling", "tba"].indexOf(params.deadline) >= 0) f.deadline = params.deadline;
      if (["10", "20", "40"].indexOf(params.prep) >= 0) f.prep = params.prep;
      if (params.eligible === "1" && state.profile) f.eligibleOnly = true;
      if (params.grade && /^(age-(11-13|14-16|17-19)|us-([6-9]|1[0-2])|uk-(7|8|9|1[0-3])|my-([1-5]|L6|U6))$/.test(params.grade)) f.grade = params.grade;
    }
    state.filters = f;
    state.shown = PAGE_SIZE;
  }

  function shareState() {
    var f = state.filters;
    return {
      q: state.q,
      subject: f.subjects,
      difficulty: f.difficulty,
      format: f.format,
      country: f.countries,
      team: f.team,
      region: f.region,
      fee: f.fee,
      deadline: f.deadline,
      prep: f.prep,
      grade: f.grade,
      eligible: f.eligibleOnly ? "1" : "",
      sort: state.sort
    };
  }
  function shareQuery() {
    if (!window.WCCore) return "";
    return window.WCCore.serializeShare(shareState(), { sort: "deadline" });
  }
  function shareUrl() {
    var qs = shareQuery();
    return location.origin + location.pathname + location.search + "#/" + (qs ? "?" + qs : "");
  }
  var shareTimer = null;
  function scheduleShare() {
    if (shareTimer) clearTimeout(shareTimer);
    shareTimer = setTimeout(function () {
      shareTimer = null;
      if (state.route.name !== "browse" || state.drawerId || !state.ready) return;
      var qs = shareQuery();
      var next = "#/" + (qs ? "?" + qs : "");
      if (location.hash !== next) history.replaceState(null, "", next);
      updateShareButton();
    }, 300);
  }
  function updateShareButton() {
    var btn = document.getElementById("share-link");
    if (!btn) return;
    btn.hidden = !(state.q || hasFilters() || state.sort !== "deadline");
  }
  function copyShareLink() {
    var url = shareUrl();
    function copied() { showToast(t("share.copied")); }
    if (navigator.share) {
      navigator.share({ title: document.title, url: url }).then(copied).catch(function (err) {
        if (err && err.name === "AbortError") return;
        fallbackCopy(url);
      });
      return;
    }
    fallbackCopy(url);
  }
  function fallbackCopy(text) {
    function done() { showToast(t("share.copied")); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { legacyCopy(text); done(); });
      return;
    }
    legacyCopy(text); done();
  }
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", "");
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }
  function openDrawerByHash(id) {
    if (location.hash === "#/c/" + id) { showDrawer(id); return; }
    if (state.route.name !== "detail" && !state.drawerId) state.drawerSource = location.hash || "#/";
    location.hash = "#/c/" + id;
  }
  function closeDrawerByHash() {
    if (state.drawerId) {
      var closedId = state.drawerId;
      var back = state.drawerSource || "#/";
      history.replaceState(null, "", back);
      hideDrawer();
      state.route = parseHash();
      renderPage(state.route);
      var row = document.querySelector('.row[data-id="' + closedId + '"]');
      if (row && row.focus) { try { row.focus(); } catch (e) {} }
      else { var main = document.getElementById("view"); if (main) main.focus(); }
    }
  }

  function renderPage(route) {
    if (route.name === "calendar") renderCalendar();
    else if (route.name === "stats") renderStats();
    else if (route.name === "saved") renderSaved();
    else if (route.name === "compare") renderCompare();
    else renderBrowsePage();
    updateCompareBar();
    window.scrollTo(0, 0);
  }
  function renderBrowsePage() {
    view.innerHTML = browseHTML();
    refreshBrowse();
    updateCompareBar();
  }

  function applyRoute() {
    state.route = parseHash();
    if (state.route.name === "browse") applyShare(state.route.params);
    closePalette();
    closeAllPops();
    if (state.route.name === "detail") {
      if (!state.byId[state.route.id]) { renderBrowsePage(); openNotFound(); return; }
      if (!document.getElementById("browse-page")) renderBrowsePage();
      showDrawer(state.route.id);
    } else {
      if (state.drawerId) hideDrawer();
      renderPage(state.route);
    }
    applyChrome();
  }
  function openNotFound() {
    var d = document.getElementById("drawer");
    document.getElementById("drawer-content").innerHTML =
      '<div class="drawer-head"><span class="drawer-head-label">EventCompass</span><button class="icon-btn drawer-close" type="button" data-act="drawer-close" aria-label="' + esc(t("common.close")) + '">' + icon("close") + "</button></div>" +
      '<div class="drawer-body"><h2 class="drawer-title">' + esc(t("notfound.title")) + "</h2>" +
      '<p class="d-text" style="margin-top:10px">' + esc(t("notfound.text")) + "</p>" +
      '<p style="margin-top:18px"><a class="btn" href="#/">' + esc(t("notfound.cta")) + "</a></p></div>";
    d.hidden = false;
    document.body.classList.add("drawer-open");
    state.drawerId = "__missing";
    syncInert();
  }

  /* ---------------- chrome / theme / language ---------------- */
  function applyChrome() {
    document.documentElement.setAttribute("data-theme", state.theme);
    document.documentElement.setAttribute("lang", state.lang);
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    document.querySelectorAll("[data-i18n-aria]").forEach(function (el) {
      el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
    });
    document.querySelectorAll(".nav a").forEach(function (a) {
      var key = a.getAttribute("data-nav");
      if (key === state.route.name) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    var sel = document.getElementById("lang-select");
    if (sel) sel.value = state.lang;
    var fu = document.getElementById("footer-updated");
    if (fu) {
      var max = "";
      state.data.forEach(function (c) { if (c.verified > max) max = c.verified; });
      fu.textContent = max ? t("footer.updated", { date: fmtDate(max) }) : "";
    }
    updateCompareBar();
    var pageName = state.route.name;
    var label = pageName === "calendar" ? t("nav.calendar") : pageName === "stats" ? t("nav.stats") : pageName === "saved" ? t("nav.saved") : pageName === "compare" ? t("nav.compare") : t("nav.browse");
    var title = "EventCompass \u2014 " + label;
    if (pageName === "detail" && state.byId[state.route.id]) title = state.byId[state.route.id].name + " \u2014 EventCompass";
    document.title = title;
  }
  function setTheme(theme) {
    state.theme = theme;
    lsWrite("theme", theme);
    applyChrome();
  }
  function setLang(code) {
    if (!WC.dicts[code]) code = "en";
    state.lang = code;
    lsWrite("lang", code);
    state.data.forEach(function (c) { c._hay = null; });
    applyChrome();
    if (state.route.name === "detail") { renderDrawer(); renderBrowsePage(); }
    else renderPage(state.route);
  }
  function buildLangSelect() {
    var sel = document.getElementById("lang-select");
    if (!sel) return;
    sel.innerHTML = WC.langs.map(function (l) {
      return '<option value="' + l.code + '">' + esc(l.label) + "</option>";
    }).join("");
    sel.value = state.lang;
  }

  /* ---------------- compare bar + toasts ---------------- */
  function updateCompareBar() {
    var bar = document.getElementById("compare-bar");
    if (!bar) return;
    var show = state.compare.length > 0 && state.route.name !== "compare";
    bar.hidden = !show;
    if (show) document.body.classList.add("has-compare");
    else document.body.classList.remove("has-compare");
    document.getElementById("compare-count").textContent = t("compare.bar", { n: state.compare.length });
    document.getElementById("compare-open").textContent = t("compare.open");
    document.getElementById("compare-clear").textContent = t("compare.clear");
  }
  function showToast(msg) {
    var el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.classList.remove("show"); }, 1900);
  }
  function toggleSave(id) {
    var i = savedIds().indexOf(id);
    if (i >= 0) { state.saved.splice(i, 1); showToast(t("toast.removed")); }
    else { state.saved.push({ id: id, status: "interested", notes: "", updatedAt: new Date().toISOString() }); showToast(t("toast.saved")); }
    persistSaved();
    var reco = document.getElementById("reco-area");
    if (reco) reco.innerHTML = recommendationHTML();
    if (state.route.name === "saved") renderSaved();
    if (state.drawerId === id) renderDrawer();
  }
  function toggleCompare(id) {
    var i = state.compare.indexOf(id);
    if (i >= 0) { state.compare.splice(i, 1); showToast(t("toast.compareRemoved")); }
    else {
      if (state.compare.length >= 3) { showToast(t("toast.compareLimit")); return; }
      state.compare.push(id); showToast(t("toast.compareAdded"));
    }
    lsWrite("compare", state.compare);
    updateCompareBar();
    if (state.drawerId === id) renderDrawer();
    if (state.route.name === "compare") renderPage(state.route);
  }
  function clearFilters() {
    state.filters = { subjects: [], difficulty: [], format: [], team: "", region: "", fee: "", deadline: "", grade: "", prep: "", countries: [], eligibleOnly: false };
    state.shown = PAGE_SIZE;
    if (document.getElementById("browse-page")) {
      document.getElementById("browse-page").outerHTML = browseHTML();
      refreshBrowse();
    } else { location.hash = "#/"; }
  }
  function removeChip(id) {
    var parts = id.split(":");
    var key = parts[0], val = parts.slice(1).join(":");
    var f = state.filters;
    if (key === "subject") f.subjects = f.subjects.filter(function (s) { return s !== val; });
    if (key === "diff") f.difficulty = f.difficulty.filter(function (s) { return s !== val; });
    if (key === "fmt") f.format = f.format.filter(function (s) { return s !== val; });
    if (key === "eligible") f.eligibleOnly = false;
    if (key === "grade") f.grade = "";
    if (key === "deadline") f.deadline = "";
    if (key === "fee") f.fee = "";
    if (key === "region") f.region = "";
    if (key === "team") f.team = "";
    if (key === "prep") f.prep = "";
    if (key === "country") f.countries = f.countries.filter(function (c) { return c !== val; });
    syncFilterInputs();
    refreshBrowse();
  }

  /* ---------------- filter popovers ---------------- */
  function closeAllPops(except) {
    document.querySelectorAll(".filter-pop").forEach(function (p) {
      if (except && p.id === except) return;
      p.hidden = true;
    });
    document.querySelectorAll(".fbtn[aria-expanded]").forEach(function (b) {
      if (except && b.getAttribute("data-pop") === except.slice(4)) return;
      b.setAttribute("aria-expanded", "false");
    });
  }
  function togglePop(key) {
    var pop = document.getElementById("pop-" + key);
    var btn = document.querySelector('.fbtn[data-pop="' + key + '"]');
    if (!pop || !btn) return;
    var opening = pop.hidden;
    closeAllPops(opening ? pop.id : null);
    pop.hidden = !opening;
    btn.setAttribute("aria-expanded", opening ? "true" : "false");
    if (opening) {
      pop.scrollTop = 0;
      var rect = pop.getBoundingClientRect();
      if (rect.right > window.innerWidth - 8) pop.classList.add("pop-right");
    }
  }
  function applyFilterInput(input) {
    var scope = input.getAttribute("data-scope");
    var val = input.value;
    var f = state.filters;
    if (scope === "subjects" || scope === "difficulty" || scope === "format") {
      var arr = f[scope === "subjects" ? "subjects" : scope];
      var i = arr.indexOf(val);
      if (input.checked && i < 0) arr.push(val);
      if (!input.checked && i >= 0) arr.splice(i, 1);
    } else if (scope === "eligible") f.eligibleOnly = !!input.checked;
    else if (scope === "grade") f.grade = val;
    else if (scope === "deadline") f.deadline = val;
    else if (scope === "fee") f.fee = val;
    else if (scope === "team") f.team = val;
    else if (scope === "region") f.region = val;
    else if (scope === "prep") f.prep = val;
    else if (scope === "countries") {
      var j = f.countries.indexOf(val);
      if (input.checked && j < 0) f.countries.push(val);
      if (!input.checked && j >= 0) f.countries.splice(j, 1);
    }
    refreshBrowse();
  }

  /* ---------------- events ---------------- */
  function onClick(e) {
    var actEl = e.target.closest("[data-act]");
    if (actEl) {
      var act = actEl.getAttribute("data-act");
      if (act === "toggle-pop") { e.preventDefault(); togglePop(actEl.getAttribute("data-pop")); return; }
      if (act === "chip-remove") { removeChip(actEl.getAttribute("data-chip")); return; }
      if (act === "clear-filters") { clearFilters(); return; }
      if (act === "copy-link") { copyShareLink(); return; }
      if (act === "load-more") { state.shown += PAGE_SIZE; refreshBrowse(); return; }
      if (act === "drawer-close") { closeDrawerByHash(); return; }
      if (act === "drawer-save") { toggleSave(actEl.getAttribute("data-id")); return; }
      if (act === "drawer-compare") { toggleCompare(actEl.getAttribute("data-id")); return; }
      if (act === "ics-one") { var one = state.byId[actEl.getAttribute("data-id")]; if (one) downloadOneICS(one); return; }
      if (act === "ics-saved") { downloadSavedICS(); return; }
      if (act === "open-row") { e.preventDefault(); openDrawerByHash(actEl.getAttribute("data-id")); return; }
      if (act === "cal-prev") { state.cal.m--; if (state.cal.m < 0) { state.cal.m = 11; state.cal.y--; } state.cal.sel = ""; renderCalendar(); return; }
      if (act === "cal-next") { state.cal.m++; if (state.cal.m > 11) { state.cal.m = 0; state.cal.y++; } state.cal.sel = ""; renderCalendar(); return; }
      if (act === "cal-today") { var n = new Date(); state.cal.y = n.getFullYear(); state.cal.m = n.getMonth(); state.cal.sel = ""; renderCalendar(); return; }
      if (act === "cal-day") {
        var date = actEl.getAttribute("data-date");
        state.cal.sel = state.cal.sel === date ? "" : date;
        renderCalendar();
        return;
      }
      if (act === "compare-remove") { toggleCompare(actEl.getAttribute("data-id")); return; }
      if (act === "pal-pick") { state.pal.idx = parseInt(actEl.getAttribute("data-idx"), 10); paletteActivate(); return; }
      if (act === "pal-compare") { toggleCompare(actEl.getAttribute("data-id")); closePalette(); return; }
      if (act === "profile-open") { openProfileDialog(); return; }
      if (act === "profile-close") { closeProfileDialog(); return; }
      if (act === "profile-clear") { clearProfile(); return; }
      if (act === "saved-remove") { state.saved = state.saved.filter(function (s) { return s.id !== actEl.getAttribute("data-id"); }); persistSaved(); renderSaved(); return; }
      if (act === "saved-export") { exportSaved(); return; }
      if (act === "saved-import") { var fi = document.getElementById("saved-import-file"); if (fi) fi.click(); return; }
      if (act === "retry") { location.reload(); return; }
      if (act === "palette-close") { closePalette(); return; }
    }
    if (e.target.closest(".filter")) return;
    if (e.target.closest(".palette")) return;
    closeAllPops();
    var row = e.target.closest(".row[data-id]");
    if (row && !e.target.closest("a,button")) { openDrawerByHash(row.getAttribute("data-id")); }
  }
  function onChange(e) {
    var el = e.target;
    if (el.id === "lang-select") { setLang(el.value); return; }
    if (el.id === "sort") { state.sort = el.value; state.shown = PAGE_SIZE; refreshBrowse(); return; }
    if (el.id === "saved-import-file") { importSavedFile(el.files && el.files[0]); el.value = ""; return; }
    if (el.matches("[data-saved-status]")) { updateSaved(el.getAttribute("data-id"), { status: el.value }); renderSaved(); return; }
    if (el.matches('.filter-pop input')) { applyFilterInput(el); }
  }
  function onInput(e) {
    if (e.target.id === "search-input") { state.q = e.target.value; state.shown = PAGE_SIZE; debounceSearch(); return; }
    if (e.target.matches("[data-saved-notes]")) { updateSaved(e.target.getAttribute("data-id"), { notes: e.target.value }); return; }
    if (e.target.id === "palette-input") {
      state.pal.q = e.target.value;
      state.pal.idx = 0;
      renderPalette();
    }
  }
  function onKeyDown(e) {
    if (e.key === "Tab") {
      var pal = document.getElementById("palette");
      if (pal && !pal.hidden) { trapTab(e, pal.querySelector(".palette-panel")); return; }
      if (state.drawerId) {
        var dr = document.getElementById("drawer");
        var panel = dr && dr.querySelector(".drawer-panel");
        if (panel) { trapTab(e, panel); return; }
      }
    }
    if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); var p = document.getElementById("palette"); if (p.hidden) openPalette(); else closePalette(); return; }
    if (e.key === "Escape") {
      if (!document.getElementById("palette").hidden) { closePalette(); return; }
      closeAllPops();
      if (state.drawerId) { closeDrawerByHash(); return; }
      return;
    }
    if (e.key === "/" && document.activeElement && !/input|textarea|select/i.test(document.activeElement.tagName)) {
      if (document.getElementById("search-input")) { e.preventDefault(); document.getElementById("search-input").focus(); return; }
    }
    if (!document.getElementById("palette").hidden) {
      if (e.key === "ArrowDown") { e.preventDefault(); paletteMove(1); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); paletteMove(-1); return; }
      if (e.key === "Enter") { e.preventDefault(); paletteActivate(); return; }
    }
    if ((e.key === "Enter" || e.key === " ") && e.target.closest && e.target.closest(".row[data-id]") && !e.target.closest("button,a")) {
      e.preventDefault();
      openDrawerByHash(e.target.closest(".row[data-id]").getAttribute("data-id"));
    }
  }
  function onHash() { applyRoute(); }
  function syncOffline() {
    var el = document.getElementById("offline-banner");
    if (el) el.hidden = navigator.onLine !== false;
  }

  /* ---------------- boot ---------------- */
  function init() {
    state.lang = lsRead("lang", "en");
    if (!WC.dicts[state.lang]) state.lang = "en";
    state.theme = lsRead("theme", "light");
    state.profile = loadProfile();
    state.saved = migrateSaved(lsRead("saved.v2", null) || lsRead("saved", []));
    state.compare = lsRead("compare", []);
    if (!Array.isArray(state.compare)) state.compare = [];
    state.route = parseHash();
    state.drawerSource = state.route.name === "detail" ? "#/" : (location.hash || "#/");
    buildLangSelect();
    applyChrome();

    document.getElementById("theme-toggle").addEventListener("click", function () { setTheme(state.theme === "dark" ? "light" : "dark"); });
    document.getElementById("profile-open").addEventListener("click", openProfileDialog);
    var pform = document.getElementById("profile-form");
    if (pform) pform.addEventListener("submit", submitProfile);
    var pdialog = document.getElementById("profile-dialog");
    if (pdialog) pdialog.addEventListener("cancel", function (ev) { ev.preventDefault(); closeProfileDialog(); });
    document.getElementById("palette-open").addEventListener("click", openPalette);
    document.getElementById("compare-open").addEventListener("click", function () { location.hash = "#/compare"; });
    document.getElementById("compare-clear").addEventListener("click", function () { state.compare = []; lsWrite("compare", []); updateCompareBar(); if (state.route.name === "compare") renderPage(state.route); });

    document.addEventListener("click", onClick);
    document.addEventListener("change", onChange);
    document.addEventListener("input", onInput);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("online", syncOffline);
    window.addEventListener("offline", syncOffline);
    syncOffline();

    state.ready = false;
    view.innerHTML = '<div class="wrap loading-state"><span class="spinner" aria-hidden="true"></span><span>' + esc(t("common.loading")) + "</span></div>";
    loadData().then(function (raw) {
      state.data = normalize(raw);
      state.byId = Object.create(null);
      state.data.forEach(function (c) { state.byId[c.id] = c; });
      state.saved = state.saved.filter(function (s) { return !!state.byId[s.id]; });
      state.compare = state.compare.filter(function (id) { return !!state.byId[id]; });
      persistSaved();
      lsWrite("compare", state.compare);
      state.ready = true;
      applyRoute();
      if (state.route.name !== "detail") applyChrome();
    }).catch(function () {
      state.error = "load";
      view.innerHTML = '<div class="wrap page"><div class="empty" style="margin-top:60px">' +
        '<p class="empty-title">' + esc(t("common.error")) + "</p>" +
        '<p class="empty-text">' + esc(t("common.errorHint")) + "</p>" +
        '<button class="btn" type="button" data-act="retry">' + esc(t("common.retry")) + "</button></div></div>";
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("../sw.js").catch(function () {});
    });
  }
})();
