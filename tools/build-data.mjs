#!/usr/bin/env node
/* Merge research/*.json into data/competitions.json (+ data/competitions.data.js).
   Usage: node tools/build-data.mjs [--check] */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const RESEARCH = path.join(ROOT, "research");
const DATA_DIR = path.join(ROOT, "data");
const OUT_JSON = path.join(DATA_DIR, "competitions.json");
const OUT_JS = path.join(DATA_DIR, "competitions.data.js");
const SITE_CONFIG = path.join(ROOT, "site.config.json");

const SUBJECTS = ["mathematics", "physics", "chemistry", "biology", "computer-science", "engineering", "business-economics", "humanities", "writing-literature", "debate-public-speaking", "arts-design", "interdisciplinary"];
const DIFFS = ["beginner", "intermediate", "advanced", "elite"];
const FORMATS = ["online", "offline", "hybrid"];
const TEAMS = ["individual", "team"];
const REGIONS = ["worldwide", "restricted"];
const DEADLINE_STATUS = ["confirmed", "expected", "rolling", "tba"];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const errors = [];
const warnings = [];
const entries = [];

function isUrl(v) {
  return typeof v === "string" && /^https?:\/\/[^\s]+$/i.test(v);
}
function isoOK(v) {
  if (!ISO.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
function str(v) { return typeof v === "string" ? v.trim() : ""; }
function slug(s) {
  return s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}
function prizeLabel(prizes) {
  const s = str(prizes);
  const low = s.toLowerCase();
  if (!low) return "";
  let best = 0;
  let sym = "$";
  const re = /(us\$|usd|\$|€|£)\s?([0-9][0-9,.]*)\s*(k|m)?/gi;
  let m;
  while ((m = re.exec(low))) {
    let n = parseFloat(m[2].replace(/,/g, ""));
    if (!Number.isFinite(n)) continue;
    if (m[3] === "k") n *= 1000;
    if (m[3] === "m") n *= 1000000;
    if (n > best) {
      best = n;
      sym = /us\$|usd|\$/i.test(m[1]) ? "$" : m[1];
    }
  }
  if (best >= 1000000) {
    const v = best / 1000000;
    return sym + (v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)) + "M";
  }
  if (best >= 1000) return sym + Math.round(best / 1000) + "k";
  if (best > 0) return sym + Math.round(best);
  if (/scholarship/.test(low)) return "Scholarships";
  if (/medal/.test(low)) return "Medals";
  if (/troph/.test(low)) return "Trophy";
  if (/certificate/.test(low)) return "Certificates";
  if (/internship/.test(low)) return "Internship";
  if (/publication|publish/.test(low)) return "Publication";
  if (/cash|prize money|monetary/.test(low)) return "Cash prizes";
  if (/recognition|award/.test(low)) return "Awards";
  return "";
}
function urlKey(u) {
  try {
    const x = new URL(u);
    return (x.host + x.pathname).toLowerCase().replace(/\/+$/, "");
  } catch { return u.toLowerCase(); }
}

if (!fs.existsSync(RESEARCH)) {
  console.error("research/ not found");
  process.exit(1);
}

const files = fs
  .readdirSync(RESEARCH)
  .filter((f) => f.endsWith(".json") && f.charAt(0) !== "_")
  .sort();
if (!files.length) {
  console.error("No research JSON files yet - nothing to build.");
  process.exit(1);
}

const seenIds = new Map();
const seenUrls = new Map();

for (const file of files) {
  let list;
  try {
    list = JSON.parse(fs.readFileSync(path.join(RESEARCH, file), "utf8"));
  } catch (e) {
    errors.push(file + ": invalid JSON - " + e.message);
    continue;
  }
  if (!Array.isArray(list)) {
    errors.push(file + ": top level must be an array");
    continue;
  }
  list.forEach((raw, i) => {
    const where = file + "[" + i + "]";
    if (!raw || typeof raw !== "object") { errors.push(where + ": not an object"); return; }
    const name = str(raw.name);
    if (!name) { errors.push(where + ": missing name"); return; }
    let id = str(raw.id) || slug(name);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
      warnings.push(where + ": id '" + id + "' invalid, slugified");
      id = slug(name);
    }
    if (seenIds.has(id)) {
      warnings.push(where + ": duplicate id '" + id + "' of " + seenIds.get(id) + " - skipped");
      return;
    }
    const url = str(raw.url);
    if (!isUrl(url)) { errors.push(where + ": url is not a valid http(s) URL: " + JSON.stringify(raw.url)); return; }
    const key = urlKey(url);
    const nameSlug = slug(name);
    if (seenUrls.has(key)) {
      const prev = seenUrls.get(key);
      if (prev.slug === nameSlug) {
        warnings.push(where + ": duplicate URL of " + prev.where + " - skipped");
        return;
      }
      warnings.push(where + ": shares URL with " + prev.where + " (different competition, kept)");
    }
    const subjects = Array.isArray(raw.subjects) ? raw.subjects.filter((s) => SUBJECTS.includes(s)) : [];
    if (!subjects.length) { errors.push(where + ": no valid subjects (got " + JSON.stringify(raw.subjects) + ")"); return; }
    if (raw.difficulty && !DIFFS.includes(raw.difficulty)) errors.push(where + ": bad difficulty '" + raw.difficulty + "'");
    if (raw.format && !FORMATS.includes(raw.format)) errors.push(where + ": bad format '" + raw.format + "'");
    if (raw.team && !TEAMS.includes(raw.team)) errors.push(where + ": bad team '" + raw.team + "'");
    const region = REGIONS.includes(raw.region) ? raw.region : "worldwide";
    const ageMin = Number.isInteger(raw.ageMin) ? raw.ageMin : null;
    const ageMax = Number.isInteger(raw.ageMax) ? raw.ageMax : null;
    if (ageMin != null && (ageMin < 8 || ageMin > 22)) errors.push(where + ": ageMin out of range");
    if (ageMax != null && (ageMax < 8 || ageMax > 22)) errors.push(where + ": ageMax out of range");
    if (ageMin != null && ageMax != null && ageMin > ageMax) errors.push(where + ": ageMin > ageMax");
    for (const k of ["registrationDeadline", "eventDate", "resultsDate"]) {
      if (raw[k] != null && raw[k] !== "" && !isoOK(raw[k])) errors.push(where + ": " + k + " not ISO date: " + JSON.stringify(raw[k]));
    }
    let deadlineStatus = str(raw.deadlineStatus);
    if (deadlineStatus && !DEADLINE_STATUS.includes(deadlineStatus)) {
      errors.push(where + ": bad deadlineStatus '" + deadlineStatus + "'");
      deadlineStatus = "";
    }
    if (!deadlineStatus) deadlineStatus = raw.registrationDeadline && isoOK(raw.registrationDeadline) ? "confirmed" : "tba";
    const deadlineWindow = str(raw.deadlineWindow);
    const hasDate = raw.registrationDeadline != null && raw.registrationDeadline !== "";
    if (deadlineStatus === "confirmed" && !isoOK(raw.registrationDeadline)) {
      errors.push(where + ": confirmed deadline needs an ISO registrationDeadline");
    }
    if (deadlineStatus === "expected") {
      if (!deadlineWindow) errors.push(where + ": expected deadline needs deadlineWindow");
      if (hasDate) errors.push(where + ": expected deadline must not set registrationDeadline");
    }
    if ((deadlineStatus === "rolling" || deadlineStatus === "tba") && hasDate) {
      errors.push(where + ": " + deadlineStatus + " deadline must not set registrationDeadline");
    }
    const verified = str(raw.verified);
    if (!isoOK(verified)) errors.push(where + ": verified must be an ISO date, got " + JSON.stringify(raw.verified));
    const feeUnknown = raw.fee === null || raw.fee === undefined || raw.fee === "";
    const fee = feeUnknown ? null : Number(raw.fee);
    if (!feeUnknown && (!Number.isFinite(fee) || fee < 0)) errors.push(where + ": fee must be a number >= 0 or null");
    const papers = Array.isArray(raw.pastPapers)
      ? raw.pastPapers.filter((p) => p && isUrl(p.url)).slice(0, 3).map((p) => ({ label: str(p.label) || "Past papers", url: p.url }))
      : [];
    if (papers.length !== (Array.isArray(raw.pastPapers) ? raw.pastPapers.length : 0)) {
      warnings.push(where + ": some pastPapers entries dropped (bad URL or >3)");
    }

    seenIds.set(id, where);
    seenUrls.set(key, { where: where, slug: nameSlug });
    entries.push({
      id,
      name,
      shortName: str(raw.shortName),
      organiser: str(raw.organiser),
      country: str(raw.country),
      url,
      sourceUrl: str(raw.sourceUrl),
      description: str(raw.description),
      subjects,
      difficulty: DIFFS.includes(raw.difficulty) ? raw.difficulty : "intermediate",
      format: FORMATS.includes(raw.format) ? raw.format : "online",
      team: TEAMS.includes(raw.team) ? raw.team : "individual",
      teamSize: str(raw.teamSize),
      ageMin,
      ageMax,
      region,
      regionNote: str(raw.regionNote),
      fee: fee === null ? null : Math.round(fee * 100) / 100,
      feeCurrency: str(raw.feeCurrency),
      feeNote: str(raw.feeNote),
      prizes: str(raw.prizes),
      prizeLabel: prizeLabel(raw.prizes),
      registrationDeadline: raw.registrationDeadline && isoOK(raw.registrationDeadline) ? raw.registrationDeadline : null,
      deadlineStatus: deadlineStatus,
      deadlineWindow: deadlineWindow,
      edition: str(raw.edition),
      registrationNote: str(raw.registrationNote),
      eventDate: raw.eventDate && isoOK(raw.eventDate) ? raw.eventDate : null,
      resultsDate: raw.resultsDate && isoOK(raw.resultsDate) ? raw.resultsDate : null,
      rounds: str(raw.rounds),
      syllabus: str(raw.syllabus),
      pastPapers: papers,
      prepHours: Number.isInteger(raw.prepHours) ? raw.prepHours : null,
      verified,
      tags: Array.isArray(raw.tags) ? raw.tags.map(str).filter(Boolean) : []
    });
    if (!str(raw.sourceUrl)) warnings.push(where + ": missing sourceUrl");
    if (!str(raw.description)) warnings.push(where + ": missing description");
  });
}

entries.sort((a, b) => a.name.localeCompare(b.name, "en"));

console.log("files: " + files.length + " | competitions: " + entries.length);
if (warnings.length) {
  console.log("\nWarnings (" + warnings.length + "):");
  warnings.slice(0, 40).forEach((w) => console.log("  - " + w));
  if (warnings.length > 40) console.log("  ... " + (warnings.length - 40) + " more");
}
if (errors.length) {
  console.log("\nErrors (" + errors.length + "):");
  errors.forEach((e) => console.log("  - " + e));
}

if (process.argv.includes("--check")) {
  process.exit(errors.length ? 1 : 0);
}

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.writeFileSync(OUT_JSON, "[\n" + entries.map((e) => JSON.stringify(e)).join(",\n") + "\n]\n");
let siteConfig = {};
try {
  siteConfig = JSON.parse(fs.readFileSync(SITE_CONFIG, "utf8"));
} catch (e) {
  warnings.push("site.config.json missing or invalid - runtime config will be empty");
}
const publicConfig = {
  siteName: str(siteConfig.siteName),
  siteUrl: str(siteConfig.siteUrl),
  description: str(siteConfig.description),
  contactEmail: str(siteConfig.contactEmail),
  repoUrl: str(siteConfig.repoUrl)
};
fs.writeFileSync(OUT_JS, "/* Generated by tools/build-data.mjs - do not edit by hand. */\nwindow.WC_CONFIG = " + JSON.stringify(publicConfig) + ";\nwindow.WC_DATA = " + JSON.stringify(entries) + ";\n");

const bySubject = {};
entries.forEach((e) => e.subjects.forEach((s) => { bySubject[s] = (bySubject[s] || 0) + 1; }));
console.log("\nWrote " + path.relative(ROOT, OUT_JSON) + " and " + path.relative(ROOT, OUT_JS));
console.log("by subject: " + Object.entries(bySubject).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + "=" + v).join(", "));
const dated = entries.filter((e) => e.registrationDeadline).length;
console.log("with deadline: " + dated + " | TBA: " + (entries.length - dated));
process.exit(errors.length ? 1 : 0);
