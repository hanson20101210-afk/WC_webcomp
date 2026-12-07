#!/usr/bin/env node
/* Verify that every official URL in data/competitions.json is reachable.
   Usage: node tools/check-links.mjs [--all] (default checks only the site url;
   --all also checks sourceUrl and past paper links). */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const FILE = path.join(ROOT, "data", "competitions.json");
const CONCURRENCY = 6;
const TIMEOUT_MS = 20000;

if (!fs.existsSync(FILE)) {
  console.error("Missing data/competitions.json - run node tools/build-data.mjs first.");
  process.exit(1);
}
const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
const all = process.argv.includes("--all");

const targets = [];
data.forEach((c) => {
  targets.push({ id: c.id, kind: "url", url: c.url });
  if (all && c.sourceUrl) targets.push({ id: c.id, kind: "source", url: c.sourceUrl });
  if (all) (c.pastPapers || []).forEach((p) => targets.push({ id: c.id, kind: "papers", url: p.url }));
});

async function check(t) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(t.url, {
      redirect: "follow",
      signal: ctrl.signal,
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
      }
    });
    try { await res.body?.cancel(); } catch {}
    return { ...t, status: res.status, final: res.url };
  } catch (e) {
    return { ...t, status: 0, error: e.name === "AbortError" ? "timeout" : String(e.message || e) };
  } finally {
    clearTimeout(timer);
  }
}

const results = [];
let i = 0;
async function worker() {
  while (i < targets.length) {
    const t = targets[i++];
    results.push(await check(t));
  }
}
const t0 = Date.now();
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, targets.length) }, worker));
results.sort((a, b) => (a.status === 200 ? 1 : 0) - (b.status === 200 ? 1 : 0));

const bad = results.filter((r) => r.status < 200 || r.status >= 400);
bad.forEach((r) => {
  console.log("  " + (r.status || "ERR") + "  " + r.kind.padEnd(6) + "  " + r.id + "\n       " + r.url + (r.error ? "\n       " + r.error : ""));
});
const ok = results.length - bad.length;
console.log("\n" + ok + "/" + results.length + " reachable (" + ((Date.now() - t0) / 1000).toFixed(1) + "s)");
if (bad.length) {
  const byId = [...new Set(bad.map((b) => b.id))];
  console.log("competitions with a broken link: " + byId.length + " -> " + byId.slice(0, 30).join(", ") + (byId.length > 30 ? ", ..." : ""));
  process.exit(1);
}
