#!/usr/bin/env node
/* Build the static publish folder (docs/) for GitHub Pages.
   Usage: node tools/publish.mjs */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "docs");
const COPY = ["index.html", "assets", "data"];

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

rm(OUT);
fs.mkdirSync(OUT, { recursive: true });
for (const item of COPY) {
  const src = path.join(ROOT, item);
  if (!fs.existsSync(src)) { console.error("missing " + item); process.exit(1); }
  walk(src, path.join(OUT, item));
}
// GitHub Pages serves 404.html for unknown paths; hand it the app shell
// so deep links still boot the client-side router.
fs.copyFileSync(path.join(ROOT, "index.html"), path.join(OUT, "404.html"));
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");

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
console.log("docs/ ready: " + files + " files, " + (bytes / 1024).toFixed(0) + " KB");
console.log("Next: git init && git add . && git commit -m \"WC WebComp\" && push to GitHub, then Settings > Pages > Deploy from branch > /docs.");
