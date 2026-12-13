(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.WCCore = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this), function () {
  "use strict";

  var DAY_MS = 86400000;
  var ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

  function pad2(n) { return n < 10 ? "0" + n : "" + n; }

  function parseISO(s) {
    if (typeof s !== "string") return null;
    var m = ISO_RE.exec(s);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return { y: y, m: mo, d: d };
  }

  function dayNumber(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / DAY_MS); }

  function todayISO(now) {
    var n = now || new Date();
    return n.getFullYear() + "-" + pad2(n.getMonth() + 1) + "-" + pad2(n.getDate());
  }

  function isoFromDayNumber(n) {
    var dt = new Date(n * DAY_MS);
    return dt.getUTCFullYear() + "-" + pad2(dt.getUTCMonth() + 1) + "-" + pad2(dt.getUTCDate());
  }

  function addDays(iso, n) {
    var a = parseISO(iso);
    if (!a) return null;
    return isoFromDayNumber(dayNumber(a.y, a.m, a.d) + n);
  }

  function daysUntil(iso, today) {
    var a = parseISO(iso);
    var t = parseISO(today || todayISO());
    if (!a || !t) return null;
    return dayNumber(a.y, a.m, a.d) - dayNumber(t.y, t.m, t.d);
  }

  function deadlineState(entry, today) {
    entry = entry || {};
    var ds = entry.deadlineStatus;
    if (!ds) ds = entry.registrationDeadline ? "confirmed" : "tba";
    if (ds === "confirmed") {
      if (!parseISO(entry.registrationDeadline)) {
        return { status: "tba", days: null, date: null };
      }
      var days = daysUntil(entry.registrationDeadline, today);
      if (days === null) return { status: "tba", days: null, date: null };
      var st = days < 0 ? "closed" : (days <= 30 ? "soon" : "open");
      return { status: st, days: days, date: entry.registrationDeadline };
    }
    if (ds === "expected") return { status: "expected", days: null, date: null };
    if (ds === "rolling") return { status: "rolling", days: null, date: null };
    return { status: "tba", days: null, date: null };
  }

  function deadlineRank(entry, today) {
    var s = deadlineState(entry, today).status;
    if (s === "open" || s === "soon") return 0;
    if (s === "expected") return 1;
    if (s === "rolling") return 2;
    if (s === "tba") return 3;
    return 4;
  }

  function icsEscape(value) {
    return String(value == null ? "" : value)
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\r\n|\r|\n/g, "\\n");
  }

  function utf8Bytes(ch) {
    var code = ch.codePointAt(0);
    if (code < 0x80) return 1;
    if (code < 0x800) return 2;
    if (code < 0x10000) return 3;
    return 4;
  }

  function foldFold(line) {
    var out = [];
    var cur = "";
    var bytes = 0;
    var i = 0;
    while (i < line.length) {
      var ch = String.fromCodePoint(line.codePointAt(i));
      var b = utf8Bytes(ch);
      if (bytes + b > 75) {
        out.push(cur);
        cur = " " + ch;
        bytes = 1 + b;
      } else {
        cur += ch;
        bytes += b;
      }
      i += ch.length;
    }
    out.push(cur);
    return out;
  }

  function icsDate(iso) { return iso.replace(/-/g, ""); }
  function icsStamp(iso) { return iso ? iso.replace(/-/g, "") + "T000000Z" : "19700101T000000Z"; }

  function buildICS(events, options) {
    options = options || {};
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//EventCompass//Deadline calendar//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:" + icsEscape(options.name || "EventCompass deadlines")
    ];
    (events || []).forEach(function (ev) {
      var start = parseISO(ev.date);
      if (!start) return;
      var end = addDays(ev.date, 1);
      lines.push("BEGIN:VEVENT");
      lines.push("UID:" + icsEscape(ev.uid || ("event-" + ev.date)));
      lines.push("DTSTAMP:" + icsStamp(ev.stamp || ev.verified || ev.date));
      lines.push("DTSTART;VALUE=DATE:" + icsDate(ev.date));
      lines.push("DTEND;VALUE=DATE:" + icsDate(end));
      lines.push("SUMMARY:" + icsEscape(ev.summary || "Competition registration deadline"));
      if (ev.description) lines.push("DESCRIPTION:" + icsEscape(ev.description));
      if (ev.url) lines.push("URL:" + icsEscape(ev.url));
      lines.push("TRANSP:TRANSPARENT");
      lines.push("END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    var folded = [];
    lines.forEach(function (line) {
      foldFold(line).forEach(function (part) { folded.push(part); });
    });
    return folded.join("\r\n") + "\r\n";
  }

  function eligReason(key, vars, level) { return { key: key, vars: vars || {}, level: level || "check" }; }

  function eligibility(profile, entry) {
    if (!profile) return { verdict: "unknown", reasons: [] };
    entry = entry || {};
    var reasons = [];
    var hard = false;
    var age = typeof profile.age === "number" ? profile.age : null;
    if (age !== null) {
      if (entry.ageMin == null && entry.ageMax == null) {
        reasons.push(eligReason("elig.ageUnknown", {}));
      } else {
        if (entry.ageMin != null && age < entry.ageMin) {
          hard = true;
          reasons.push(eligReason("elig.ageBelow", { age: entry.ageMin }, "no"));
        }
        if (entry.ageMax != null && age > entry.ageMax) {
          hard = true;
          reasons.push(eligReason("elig.ageAbove", { age: entry.ageMax }, "no"));
        }
      }
    }
    if (profile.team && entry.team && profile.team !== entry.team) {
      hard = true;
      reasons.push(eligReason(profile.team === "individual" ? "elig.teamOnly" : "elig.individualOnly", {}, "no"));
    }
    if (entry.region === "restricted") {
      var note = String(entry.regionNote || "").toLowerCase();
      var country = String(profile.country || "").toLowerCase();
      if (country && note.indexOf(country) >= 0) {
        hard = true;
        reasons.push(eligReason("elig.regionNames", { country: profile.country }, "no"));
      } else {
        reasons.push(eligReason("elig.regionCheck", {}));
      }
    }
    if (profile.maxFee != null && entry.fee != null && entry.fee > profile.maxFee) {
      reasons.push(eligReason("elig.fee", { fee: entry.fee, currency: entry.feeCurrency || "" }, "warn"));
    }
    if (profile.maxFee != null && entry.fee == null) {
      reasons.push(eligReason("elig.feeUnknown", {}, "warn"));
    }
    if (hard) return { verdict: "not-eligible", reasons: reasons };
    var hasWarn = reasons.some(function (r) { return r.level === "warn"; });
    return { verdict: reasons.length ? (hasWarn ? "check" : "check") : "eligible", reasons: reasons };
  }

  function recommendation(profile, entry, today) {
    if (!profile || !entry) return null;
    var score = 0;
    var reason = "rec.general";
    var top = 0;
    var subs = Array.isArray(profile.subjects) ? profile.subjects : [];
    var overlap = (entry.subjects || []).filter(function (s) { return subs.indexOf(s) >= 0; });
    if (overlap.length) {
      score += 40;
      top = 40;
      reason = "rec.subject";
    }
    if (profile.age != null && entry.ageMin != null && entry.ageMax != null &&
        profile.age >= entry.ageMin && profile.age <= entry.ageMax) {
      score += 20;
      if (20 > top) { top = 20; reason = "rec.age"; }
    }
    if (entry.fee === 0) {
      score += 15;
      if (15 > top) { top = 15; reason = "rec.free"; }
    } else if (profile.maxFee != null && entry.fee != null && entry.fee <= profile.maxFee) {
      score += 10;
      if (10 > top) { top = 10; reason = "rec.fee"; }
    }
    if (profile.formats && profile.formats.indexOf(entry.format) >= 0) {
      score += 10;
      if (10 > top) { top = 10; reason = "rec.format"; }
    }
    if (profile.weeklyHours && entry.prepHours != null) {
      var weeks = entry.prepHours / profile.weeklyHours;
      if (weeks <= 8) {
        score += 8;
        if (8 > top) { top = 8; reason = "rec.prep"; }
      } else if (weeks > 26) {
        score -= 5;
      }
    }
    var state = deadlineState(entry, today);
    if (state.status === "open" || state.status === "soon") {
      if (state.days != null && state.days >= 0) {
        var bonus = state.days <= 14 ? 20 : (state.days <= 30 ? 12 : (state.days <= 60 ? 6 : 0));
        score += bonus;
        if (bonus > top) { top = bonus; reason = "rec.deadline"; }
      }
    }
    return { score: score, reasonKey: reason };
  }

  function fitScore(profile, entry, today) {
    var r = recommendation(profile, entry, today);
    return r ? Math.max(0, Math.min(100, r.score)) : 0;
  }

  function rankRecommendations(profile, entries, today, limit) {
    if (!profile || !Array.isArray(entries)) return [];
    var out = [];
    entries.forEach(function (entry) {
      var r = recommendation(profile, entry, today);
      if (r && r.score > 0) out.push({ entry: entry, score: r.score, reasonKey: r.reasonKey });
    });
    out.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return String(a.entry.name).localeCompare(String(b.entry.name), "en");
    });
    return out.slice(0, limit || 3);
  }

  var SHARE_KEYS = ["q", "subject", "difficulty", "format", "team", "region", "fee", "deadline", "grade", "prep", "country", "eligible", "sort"];
  var LIST_KEYS = { subject: 1, difficulty: 1, format: 1, country: 1 };

  function parseShare(input) {
    var out = {};
    if (typeof input !== "string" || !input) return out;
    var s = input;
    var hash = s.indexOf("#");
    if (hash >= 0) s = s.slice(hash + 1);
    var qm = s.indexOf("?");
    if (qm >= 0) s = s.slice(qm + 1);
    else if (s.charAt(0) === "?") s = s.slice(1);
    if (!s) return out;
    s.split("&").forEach(function (pair) {
      if (!pair) return;
      var eq = pair.indexOf("=");
      var rawK = eq < 0 ? pair : pair.slice(0, eq);
      var rawV = eq < 0 ? "" : pair.slice(eq + 1);
      var k;
      var v;
      try { k = decodeURIComponent(rawK.replace(/\+/g, " ")); } catch (e) { return; }
      try { v = decodeURIComponent(rawV.replace(/\+/g, " ")); } catch (e) { return; }
      if (SHARE_KEYS.indexOf(k) < 0) return;
      if (LIST_KEYS[k]) {
        out[k] = v.split(",").map(function (x) { return x.trim(); }).filter(Boolean);
      } else {
        out[k] = v;
      }
    });
    return out;
  }

  function serializeShare(state, defaults) {
    defaults = defaults || {};
    var parts = [];
    SHARE_KEYS.forEach(function (key) {
      var value = state ? state[key] : undefined;
      var def = defaults[key];
      if (value == null || value === "") return;
      if (Array.isArray(value)) {
        if (!value.length) return;
        if (Array.isArray(def) && value.slice().sort().join(",") === def.slice().sort().join(",")) return;
        parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(value.join(",")));
        return;
      }
      if (def !== undefined && String(value) === String(def)) return;
      parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(value)));
    });
    return parts.join("&");
  }

  return {
    parseISO: parseISO,
    todayISO: todayISO,
    daysUntil: daysUntil,
    addDays: addDays,
    deadlineState: deadlineState,
    deadlineRank: deadlineRank,
    icsEscape: icsEscape,
    foldLine: foldFold,
    buildICS: buildICS,
    eligibility: eligibility,
    recommendation: recommendation,
    rankRecommendations: rankRecommendations,
    fitScore: fitScore,
    parseShare: parseShare,
    serializeShare: serializeShare,
    SHARE_KEYS: SHARE_KEYS
  };
});
