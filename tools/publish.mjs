#!/usr/bin/env node
/* Build the static publish folder (docs/) for GitHub Pages.
   Usage: node tools/publish.mjs [--prerender] [--check] [--allow-placeholder]
   Default is a compact single-page build; --prerender adds /c/<id>/ pages. */
import fs from "node:fs";
import path from "node:path";
import { deadlineCalendar } from "./deadlines-ics.mjs";
import { writeEntryPages } from "./prerender.mjs";

const ROOT = process.cwd();
const ARGS = process.argv.slice(2);
const ALLOW_PLACEHOLDER = ARGS.includes("--allow-placeholder");
const CHECK = ARGS.includes("--check");
const PRERENDER = ARGS.includes("--prerender");
const OUT = CHECK ? path.join(ROOT, ".publish-check") : path.join(ROOT, "docs");
const COPY = ["index.html", "categories.html", "competitions", "events", "news", "announcements", "assets", "data", "manifest.webmanifest", "sw.js"];

function rm(p) {
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}
function walk(src, dst) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const name of fs.readdirSync(src)) walk(path.join(src, name), path.join(dst, name));
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

if (!fs.existsSync(path.join(ROOT, "data", "competitions.json"))) {
  console.error("data/competitions.json missing - run node tools/build-data.mjs first.");
  process.exit(1);
}

const configPath = path.join(ROOT, "site.config.json");
if (!fs.existsSync(configPath)) {
  console.error("site.config.json missing - add siteUrl, siteName, description, contactEmail and repoUrl.");
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const siteUrl = String(config.siteUrl || "").trim();
const placeholder = !siteUrl || /example\.com|YOUR-USERNAME|localhost/i.test(siteUrl);
if (placeholder && !ALLOW_PLACEHOLDER) {
  console.error("site.config.json siteUrl is still a placeholder: " + (siteUrl || "(empty)"));
  console.error("Set the real URL, or pass --allow-placeholder to build a local preview with a warning.");
  process.exit(1);
}
if (placeholder) console.warn("WARNING: publishing with a placeholder siteUrl; canonical URLs will be wrong until it is set.");
if (CHECK) console.log("publish --check: building to a temp directory for comparison");

rm(OUT);
fs.mkdirSync(OUT, { recursive: true });
for (const item of COPY) {
  const src = path.join(ROOT, item);
  if (!fs.existsSync(src)) { console.error("missing " + item); process.exit(1); }
  walk(src, path.join(OUT, item));
}
// The source footer links to docs/deadlines.ics (valid when browsing the repo);
// inside the published site the file sits at the root, so rewrite the copy.
const entries = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "competitions.json"), "utf8"));
const homeUrl = new URL("./", siteUrl).href;
const homeDesc = String(config.description || "A curated, verified directory of competitions open to secondary-school students worldwide.").trim();

function xml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
const websiteLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: String(config.siteName || "EventCompass"),
  url: homeUrl,
  description: homeDesc
};
const homeMeta = [
  '<link rel="canonical" href="' + xml(homeUrl) + '">',
  '<meta property="og:type" content="website">',
  '<meta property="og:site_name" content="' + xml(config.siteName || "EventCompass") + '">',
  '<meta property="og:title" content="EventCompass — Competitions for secondary students">',
  '<meta property="og:description" content="' + xml(homeDesc) + '">',
  '<meta property="og:url" content="' + xml(homeUrl) + '">',
  '<meta name="twitter:card" content="summary">',
  '<meta name="twitter:title" content="EventCompass — Competitions for secondary students">',
  '<meta name="twitter:description" content="' + xml(homeDesc) + '">',
  '<script type="application/ld+json">' + JSON.stringify(websiteLd).replace(/</g, "\\u003c") + "</script>"
].join("\n");

// The source footer links to docs/deadlines.ics (valid when browsing the repo);
// inside the published site the file sits at the root, so rewrite the copy.
let shell = fs.readFileSync(path.join(ROOT, "competitions", "index.html"), "utf8").replace(/docs\/deadlines\.ics/g, "deadlines.ics");
if (shell.indexOf("<!-- meta:start -->") !== -1) {
  shell = shell.replace(/<!-- meta:start -->[\s\S]*?<!-- meta:end -->/, "<!-- meta:start -->\n" + homeMeta + "\n<!-- meta:end -->");
} else {
  shell = shell.replace("</head>", homeMeta + "\n</head>");
}
fs.writeFileSync(path.join(OUT, "competitions", "index.html"), shell);
// GitHub Pages serves 404.html for unknown paths; hand it the home page.
fs.writeFileSync(path.join(OUT, "404.html"), fs.readFileSync(path.join(OUT, "index.html"), "utf8"));
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");

const calendar = deadlineCalendar(entries);
fs.writeFileSync(path.join(OUT, "deadlines.ics"), calendar.text);
console.log("deadlines.ics: " + calendar.count + " confirmed future deadlines");

let pageCount = 0;
if (PRERENDER) {
  pageCount = writeEntryPages(entries, OUT, config);
  console.log("prerendered entry pages: " + pageCount);
} else {
  console.log("static entry pages: skipped (compact build; pass --prerender to include them)");
}

const maxVerified = entries.reduce((m, c) => (c.verified > m ? c.verified : m), "");
const entryUrls = PRERENDER ? entries.map((c) =>
  "  <url><loc>" + xml(homeUrl + "c/" + encodeURIComponent(c.id) + "/") + "</loc>" + (c.verified ? "<lastmod>" + c.verified + "</lastmod>" : "") + "</url>"
) : [];
const sitemap = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  "  <url><loc>" + xml(homeUrl) + "</loc>" + (maxVerified ? "<lastmod>" + maxVerified + "</lastmod>" : "") + "</url>"
].concat(entryUrls).concat(["</urlset>", ""]).join("\n");
fs.writeFileSync(path.join(OUT, "sitemap.xml"), sitemap);
fs.writeFileSync(path.join(OUT, "robots.txt"), "User-agent: *\nAllow: /\n\nSitemap: " + homeUrl + "sitemap.xml\n");
const llms = ["# EventCompass", "", "> " + homeDesc, "",
  "Every competition is checked against its official website; the verified date is shown on the page. Competition names and descriptions are English; the app interface is available in 11 languages.",
  "", "Official site: " + homeUrl, ""
].concat(PRERENDER ? ["## Competitions", ""].concat(entries.map((c) => "- [" + c.name + "](" + homeUrl + "c/" + encodeURIComponent(c.id) + "/)")) : [
  "## Catalogue", "",
  "- [Browse all competitions](" + homeUrl + ")",
  "- [Deadline calendar](" + homeUrl + "deadlines.ics)",
  "- [Machine-readable data](" + homeUrl + "data/competitions.json)",
  "", "The single-page app at the official site contains every entry; no per-entry HTML pages are published in this compact build."
]).concat(["", ""]).join("\n");
fs.writeFileSync(path.join(OUT, "llms.txt"), llms);

let files = 0;
let bytes = 0;
function count(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) count(p);
    else { files++; bytes += st.size; }
  }
}
count(OUT);
console.log((CHECK ? "temp build" : "docs/ ready") + ": " + files + " files, " + (bytes / 1024).toFixed(0) + " KB");

if (CHECK) {
  const expected = path.join(ROOT, "docs");
  function list(dir, prefix) {
    const out = [];
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      const rel = prefix ? prefix + "/" + name : name;
      if (fs.statSync(p).isDirectory()) out.push.apply(out, list(p, rel));
      else out.push(rel);
    }
    return out.sort();
  }
  if (!fs.existsSync(expected)) {
    console.error("publish --check: docs/ does not exist; run publish first.");
    rm(OUT);
    process.exit(1);
  }
  const a = list(expected, "");
  const b = list(OUT, "");
  const diffs = [];
  for (const f of a) if (b.indexOf(f) === -1) diffs.push("removed: " + f);
  for (const f of b) {
    if (a.indexOf(f) === -1) { diffs.push("added: " + f); continue; }
    const x = fs.readFileSync(path.join(expected, f));
    const y = fs.readFileSync(path.join(OUT, f));
    if (!x.equals(y)) diffs.push("changed: " + f);
  }
  rm(OUT);
  if (diffs.length) {
    console.log("publish --check: " + diffs.length + " difference(s)");
    diffs.slice(0, 40).forEach((d) => console.log("  " + d));
    process.exit(1);
  }
  console.log("publish --check: docs/ is up to date");
  process.exit(0);
}
console.log("Next: commit docs/ and publish from the docs folder, or deploy it as a static site.");
console.log((PRERENDER ? "Full build: " : "Compact build: ") + files + " files." + (PRERENDER ? " Static entry pages included." : " Use --prerender only when you want static entry pages for search engines."));
