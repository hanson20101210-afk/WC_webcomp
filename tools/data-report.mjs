#!/usr/bin/env node
/* Coverage and integrity report for the competition dataset.
   Usage: node tools/data-report.mjs [--json] [--check] [--strict] */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const FILE = path.join(ROOT, "data", "competitions.json");
if (!fs.existsSync(FILE)) {
  console.error("Missing data/competitions.json - run node tools/build-data.mjs first.");
  process.exit(1);
}
const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
const args = new Set(process.argv.slice(2));
const asJSON = args.has("--json");
const check = args.has("--check");
const strict = args.has("--strict");

const FIELDS = [
  ["name", "Name"], ["organiser", "Organiser"], ["country", "Country"], ["url", "Official URL"],
  ["sourceUrl", "Verification source"], ["description", "Description"], ["subjects", "Subjects"],
  ["difficulty", "Difficulty"], ["format", "Format"], ["team", "Team"], ["teamSize", "Team size"],
  ["ageMin", "Age minimum"], ["ageMax", "Age maximum"], ["region", "Region"], ["regionNote", "Region note"],
  ["fee", "Fee"], ["feeCurrency", "Fee currency"], ["feeNote", "Fee note"], ["prizes", "Prizes"],
  ["registrationDeadline", "Confirmed deadline"], ["deadlineStatus", "Deadline status"],
  ["deadlineWindow", "Deadline window"], ["registrationNote", "Registration note"],
  ["eventDate", "Event date"], ["resultsDate", "Results date"], ["rounds", "Rounds"],
  ["syllabus", "Syllabus"], ["pastPapers", "Past papers"], ["prepHours", "Prep hours"],
  ["verified", "Verified date"], ["tags", "Tags"]
];

function present(v) {
  if (v == null) return false;
  if (typeof v === "string") return v.trim() !== "";
  if (Array.isArray(v)) return v.length > 0;
  return true;
}
function pct(n) { return data.length ? (n / data.length * 100).toFixed(0) + "%" : "0%"; }
function statusOf(c) {
  if (c.deadlineStatus) return c.deadlineStatus;
  return c.registrationDeadline ? "confirmed" : "tba";
}
function iso(s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")); }
function todayISO() {
  const n = new Date();
  return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0");
}
function addMonths(ym, n) {
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + n;
  const d = new Date(y, m, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
function norm(s) { return String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim(); }
function urlKey(u) {
  try { const x = new URL(u); return (x.host + x.pathname).toLowerCase().replace(/\/+$/, ""); }
  catch { return String(u || "").toLowerCase(); }
}

const coverage = FIELDS.map(([key, label]) => {
  let n = 0;
  data.forEach((c) => { if (present(c[key])) n++; });
  return { key: key, label: label, count: n, total: data.length, percent: data.length ? Math.round(n / data.length * 100) : 0 };
});

const statusCounts = { confirmed: 0, expected: 0, rolling: 0, tba: 0 };
data.forEach((c) => { const s = statusOf(c); statusCounts[s] = (statusCounts[s] || 0) + 1; });

const thisMonth = todayISO().slice(0, 7);
const months = [];
for (let i = 0; i < 12; i++) {
  const ym = addMonths(thisMonth, i);
  months.push({ month: ym, count: data.filter((c) => statusOf(c) === "confirmed" && c.registrationDeadline && c.registrationDeadline.slice(0, 7) === ym).length });
}

const today = todayISO();
const stale = data.filter((c) => {
  if (!iso(c.verified)) return true;
  const days = Math.round((Date.parse(today + "T00:00:00Z") - Date.parse(c.verified + "T00:00:00Z")) / 86400000);
  return days >= 180;
}).map((c) => ({ id: c.id, verified: c.verified }));

const byId = new Map(), byName = new Map(), byUrl = new Map();
const dupIds = [], dupNames = [], dupUrls = [];
data.forEach((c) => {
  if (byId.has(c.id)) dupIds.push(c.id); else byId.set(c.id, c.id);
  const nk = norm(c.name);
  if (byName.has(nk)) dupNames.push([byName.get(nk), c.id]); else byName.set(nk, c.id);
  const uk = urlKey(c.url);
  if (byUrl.has(uk)) dupUrls.push([byUrl.get(uk), c.id]); else byUrl.set(uk, c.id);
});

const integrity = [];
const addError = (msg) => integrity.push(msg);
data.forEach((c) => {
  if (!c.id) addError(c.name + ": missing id");
  if (!c.url) addError((c.id || c.name) + ": missing official url");
  if (!c.sourceUrl) addError((c.id || c.name) + ": missing sourceUrl");
  const s = statusOf(c);
  if (s === "confirmed" && !iso(c.registrationDeadline)) addError((c.id || c.name) + ": confirmed deadline without an ISO date");
  if (s === "expected" && !present(c.deadlineWindow)) addError((c.id || c.name) + ": expected deadline without a window");
  if (s !== "confirmed" && c.registrationDeadline) addError((c.id || c.name) + ": date set while status is " + s);
});
if (dupIds.length) addError("duplicate ids: " + dupIds.join(", "));
if (dupNames.length) addError("duplicate names: " + dupNames.map((p) => p.join(" = ")).join("; "));

const gaps = data.map((c) => {
  const status = statusOf(c);
  let score = 0;
  const reasons = [];
  if (c.fee === 0) { score += 2; reasons.push("free"); }
  if (c.region === "worldwide") { score += 1; reasons.push("worldwide"); }
  const lo = c.ageMin == null ? 11 : c.ageMin;
  const hi = c.ageMax == null ? 19 : c.ageMax;
  if (lo <= 14 && hi >= 18) { score += 2; reasons.push("ages 14-18"); }
  if (status === "tba" || status === "expected") { score += 3; reasons.push("no confirmed deadline"); }
  return { id: c.id, name: c.name, score: score, reasons: reasons };
}).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, 10);

const out = {
  generated: today,
  entries: data.length,
  fields: FIELDS.length,
  coverage: coverage,
  deadlineStatus: statusCounts,
  deadlinesByMonth: months,
  staleVerified: stale,
  duplicates: { ids: dupIds, names: dupNames, urls: dupUrls },
  integrity: integrity,
  gaps: gaps
};

if (asJSON) {
  console.log(JSON.stringify(out, null, 2));
} else {
  console.log("EventCompass data report - " + out.generated);
  console.log("Entries: " + data.length + " | fields tracked: " + FIELDS.length);
  console.log("\nCoverage");
  coverage.forEach((c) => console.log("  " + c.label.padEnd(24) + String(c.count).padStart(4) + " / " + c.total + "  " + c.percent + "%"));
  console.log("\nDeadline status: " + Object.entries(statusCounts).map(([k, v]) => k + "=" + v).join(", "));
  console.log("\nConfirmed deadlines by month");
  months.forEach((m) => console.log("  " + m.month + "  " + m.count));
  console.log("\nStale verified dates (180+ days): " + stale.length);
  if (stale.length) console.log("  " + stale.slice(0, 12).map((s) => s.id + "@" + s.verified).join(", ") + (stale.length > 12 ? " ..." : ""));
  console.log("\nDuplicates: ids=" + dupIds.length + " names=" + dupNames.length + " urls=" + dupUrls.length);
  if (dupIds.length) console.log("  ids: " + dupIds.join(", "));
  if (dupNames.length) console.log("  names: " + dupNames.map((p) => p.join(" = ")).join("; "));
  if (dupUrls.length) console.log("  urls: " + dupUrls.map((p) => p.join(" = ")).join("; "));
  console.log("\nIntegrity: " + (integrity.length ? integrity.length + " issue(s)" : "clean"));
  integrity.forEach((e) => console.log("  - " + e));
  console.log("\nTop gaps");
  gaps.forEach((g) => console.log("  " + g.id.padEnd(36) + g.score + "  " + g.reasons.join(", ")));
}

if (strict && integrity.length) process.exit(1);
if (check) {
  if (integrity.length) console.log("\n--check: " + integrity.length + " warning(s), exit 0 (use --strict to fail)");
  else console.log("\n--check: clean");
  process.exit(0);
}
