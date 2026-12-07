import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";

const root = process.argv[2] || ".";
const jsDir = path.join(root, "assets/js");
const context = vm.createContext({});
context.window = context;
context.self = context;
const load = (p) => vm.runInContext(fs.readFileSync(p, "utf8"), context, { filename: p });
load(path.join(jsDir, "i18n.js"));
const langsDir = path.join(jsDir, "langs");
const files = fs.readdirSync(langsDir).filter((f) => f.endsWith(".js"));
for (const f of files) load(path.join(langsDir, f));

const WC = context.WC;
if (!WC) { console.error("WC not defined"); process.exit(1); }
const base = WC.dicts.en;
const baseKeys = Object.keys(base);
let fail = 0;
console.log("base keys:", baseKeys.length);
for (const l of WC.langs) {
  const d = WC.dicts[l.code];
  if (!d) { console.log("MISSING PACK", l.code); fail++; continue; }
  const keys = Object.keys(d);
  const missing = baseKeys.filter((k) => !(k in d));
  const extra = keys.filter((k) => !(k in base));
  console.log(`${l.code.padEnd(8)} keys=${String(keys.length).padStart(3)} missing=${missing.length} extra=${extra.length}`);
  if (missing.length) { console.log("   missing:", missing.join(", ")); fail++; }
  if (extra.length) { console.log("   extra:", extra.join(", ")); fail++; }
}
console.log(fail ? "FAIL" : "OK");
process.exit(fail ? 1 : 0);
