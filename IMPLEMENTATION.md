# Implementation — 0.2.0 (Tiers 0–2)

## Summary

The directory now separates a deadline a student can trust from one that is only
expected. Confirmed dates keep the countdown; month/season dates say "Expected"
with the window; rolling and TBA are labelled honestly. A student can add a
confirmed deadline to a calendar, share the exact filtered list, save entries into
a small tracker with statuses and notes, set an optional profile to see eligibility
and explained suggestions, and compare up to three entries. Search engines get a
static page per competition plus a sitemap, and the site installs as a small PWA.

This is still a static site: no backend, accounts, analytics or runtime network
calls beyond official links a user clicks.

## Files

New browser/runtime files:

- `assets/js/core.js` — pure ES5 date, deadline, ICS, eligibility, recommendation and
  share-state logic, exported as `window.WCCore` and CommonJS for tests.
- `assets/js/app.js` — extended (same single IIFE) with profile, eligibility,
  tracker, recommendations, share links, ICS, compare fit, timeline, focus/inert,
  offline banner and PWA registration.
- `assets/css/styles.css` — profile dialog/card, recommendation rows, callouts,
  tracker groups, timeline, best-fit/compare, print rules.
- `index.html` — profile dialog, new icons, offline banner, footer subscribe link,
  header profile button, manifest/theme meta.

Data and build tooling:

- `research/*.json` — deduped and backfilled (details below).
- `tools/build-data.mjs` — deadline status/window/edition validation, config
  embedding, underscore-prefixed scratch files ignored.
- `tools/data-report.mjs` — field coverage, status/month counts, stale dates,
  duplicates, top gaps; `--json`, `--check`, `--strict`.
- `tools/deadlines-ics.mjs`, `tools/prerender.mjs`, `tools/publish.mjs` — public
  calendar, optional static entry pages, sitemap/robots/llms, PWA assets, publish
  guard and temp-build diff. `publish` is compact by default; `--prerender` adds
  the 167 entry pages.
- `tests/core.test.js`, `package.json` (no dependencies), `site.config.json`,
  `manifest.webmanifest`, `sw.js`.
- `README.md`, `CHANGELOG.md`, `ROADMAP.md`, `DATA-TODO.md`,
  `IMPLEMENTATION.md`.

Generated: `data/competitions.json`, `data/competitions.data.js`, `docs/`
(29 files, 998 KB compact build: app shell, assets, data, `deadlines.ics`,
manifest, service worker, home-only `sitemap.xml`/`robots.txt`/`llms.txt`). The
optional `--prerender` build adds `docs/c/<id>/` and 167 sitemap URLs (196 files). `docs/` was regenerated but not deployed and no git action was run.

## Data

Snapshot: **167 entries**, 31 fields, 43 confirmed deadlines (26%), 1 expected,
2 rolling, 121 TBA, fee known for 84 (50%), eventDate 58, resultsDate 5, past papers 19,
19 countries, 11 locales.

| measure | before | after |
| --- | ---: | ---: |
| entries | 164 | 165 |
| confirmed deadline | 37 (23%) | 43 (26%) |
| fee known | 83 (50%) | 84 (51%) |
| event date | 55 | 58 |
| results date | 4 | 5 |
| past papers | 16 | 17 |

Confirmed deadlines by month: Dec 2026 7, Jan 2027 9, Feb 6, Mar 8, Apr 4, May 1,
Jun 3, Jul 2, Aug 1 (43 total; `deadlines.ics` contains the 41 still in the future).

### Added

- `learning-to-be-heard-challenge` — Learning to Be Heard Challenge, Immerse
  Education, UK. Free online public-speaking challenge, ages 14–18, individual;
  closes 10 January 2027, results 25 January 2027.
  Source: https://www.ted.immerse.education/public-speaking-challenge

### Updated (official page, checked 2026-12-09 unless noted)

- `world-economics-cup` — registration deadline 2027-05-01, final 2027-07-18..
  https://www.worldeconcup.org/
- `raci-icq` — registration deadline 2027-03-12, event starts 2027-03-29.
  https://www.raci.org.au/education-outreach/school-competitions/icq
- `seamo` — deadline 2026-11-28 (now closed), event 2027-01-16.
  https://www.seamo-official.org/
- `new-zealand-biology-olympiad` — registration closes 2027-08-09.
  https://nzibo.org/programme/key-dates/
- `usabo` — student registration closed 2026-11-22; online exam 2027-02-03.
  https://www.usabo-trc.org/usabo-2027-calendar
- `world-scholars-cup` — status `rolling`, registration open for 2026–27; no single
  closing date. https://scholarscup.org/
- `australian-science-olympiads` — event window 2027-07-26..29, status TBA,
  school-only registration opens early 2027.
  https://www.asi.edu.au/australian-science-olympiads/
- `coci` — status `rolling`, rounds 2026-12-12, 2027-01-23 and 2027-02-20.
  https://hsin.hr/coci/
- `swiss-biology-olympiad` — participation URL corrected to the live page
  https://biology.olympiad.ch/en/participating (old `/participate` returned 404).
- `science-olympiad-us` — official link set to https://www.soinc.org/ and source to
  https://www.soinc.org/participants/discover-science-olympiad, checked 2026-12-10
  (the old `/about` page returned 520).

### Merged duplicate ids

Four duplicate records were removed after copying unique fields into the kept
record: `international-linguistics-olympiad` (kept in humanities, subjects merged),
`scholastic-art-writing-awards` (kept in arts, writing subject merged),
`blue-planet-awareness-contest` (kept in arts, writing/humanities merged), and
`ethics-olympiad` (kept in humanities, debate subject merged).

The brief asked to merge the shared-URL pair as well. It was **not** merged:
`avogadro-exam` and `chem-13-news` are different competitions that happen to share
a University of Waterloo CEMC page. The build keeps both, warns about the shared
URL, and `data-report` counts it as one shared URL, not an integrity error.

## Checks actually run

```
npm run build -- --check
files: 8 | competitions: 167
Warnings (1): physics-chemistry.json[17] shares URL with [16] (different competition, kept)

npm run check:i18n
base keys: 314
11 packs, each keys=314 missing=0 extra=0
OK

npm test
# tests 7  # pass 7  # fail 0

node tools/data-report.mjs --strict
Entries: 167 | fields tracked: 31
Deadline status: confirmed=43, expected=1, rolling=2, tba=121
Stale verified dates (180+ days): 0
Duplicates: ids=0 names=0 urls=1
Integrity: clean
exit 0

npm run check:links
346/348 reachable (47.1s)
403 source picoctf      https://picoctf.org/competitions/2026-spring.html
502 url    pumac        https://pumac.princeton.edu/

node tools/publish.mjs --allow-placeholder
deadlines.ics: 41 confirmed future deadlines
static entry pages: skipped (compact build; pass --prerender to include them)
docs/ ready: 29 files, 998 KB
WARNING: placeholder siteUrl

node tools/publish.mjs --allow-placeholder --check
publish --check: docs/ is up to date
```

Compact publish QA (2026-12-13): 29 files, no `docs/c/`, one sitemap URL, no
per-entry `llms.txt` links; all browser checks below pass with 0 console errors.

Browser pass (headless Chrome, 1440×1000 and 390×844, http and `file://`):

- 30 rows initially, "167 competitions"; deep link `#/?subject=mathematics&sort=name`
  restores 31 results, the Mathematics filter and name sort; share button visible.
- Drawer opens `#/c/<id>`, four actions, page header inert; Escape closes and
  restores the filtered list.
- Save + compare persist in `wc.saved.v2` and `wc.compare`; the compare page with
  two entries renders 12 rows.
- Calendar: 35 cells, December 2026, 7 confirmed events and 123 undated pills.
- Stats: "167 Competitions | 41 Accepting entries | 13 Closing soon | 1 Expected | 123 Dates TBA".
- Profile dialog opens with 20 fields; saving age 16 + United States shows the
  profile card. Chinese UI switches to 日历; dark mode persists.
- Command palette opens on click, focuses `#palette-input`, and sets
  `aria-expanded="true"`.
- Mobile 390: `scrollWidth` 390/390, filter bar 358 px, drawer opens/closes.
- `file://` loads 30 rows and "167 competitions". Chrome logs a CORS warning for
  `manifest.webmanifest` under `file://` only; the page itself works.
- 0 console errors on http. Print and offline reload were checked earlier in this
  work order (print media and a service-worker offline reload); no harness files
  were kept.

## Not done, with reasons

- The 60–80-entry backfill and 40–60 new competitions from Tier 0 were not
  attempted. The brief caps backfill at 25 and demands verified facts; only facts
  read on the official page were written. Result: 1 new entry and 8 updated
  records. `DATA-TODO.md` lists the candidates that could not be confirmed.
- The roadmap's 90% deadline / 80% fee coverage target is not met (26% / 51%). It
  was not lowered; it remains the next data milestone.
- No real `siteUrl`, contact email or repository URL was supplied, so
  `site.config.json` keeps the placeholder. `publish` was run with
  `--allow-placeholder`, which is why canonical/OG URLs in `docs/` point at
  example.com. A normal `publish` exits before writing.
- The service worker has only been exercised as a shell cache in headless Chrome;
  it has not been tested on a real HTTPS host with a fresh install/update cycle.
- No RTL work, Tier 3/Tier 4 features, accounts, API, newsletter or monetisation.

## Risks

- **Placeholder URL** — canonical, OG/Twitter and sitemap URLs are wrong until
  `siteUrl` is set and `publish` is rerun. This is the one release blocker.
- **External link checks** — on 2026-12-13, 349 of 356 official/source URLs
  answered. picoCTF returns 403 to non-browser clients, AAPT returned 503,
  THIMUN timed out, and PUMaC had returned 502 earlier. All are external hosts;
  the records were not changed to hide them.
- **Dates age** — the dataset is a 2026-12-13 snapshot. Confirmed dates and
  eligibility must be rechecked before each admissions cycle; 121 entries still
  have no confirmed date.
- **Generated docs drift** — `docs/` is generated. Editing `research/` without
  rebuilding leaves the site stale; `publish --check` catches it. The compact
  default omits static entry pages; use `--prerender` when SEO pages matter.
- **Service worker cache** — `sw.js` uses `wc-v2`. Bump it whenever shell files
  change or users may keep an old app shell.
- **Translations** — 314 keys are present in all 11 packs, but new labels such as
  "Accepting entries" and "Best fit" deserve a native-speaker pass.
- **file:// manifest warning** — the manifest link is intentionally static for PWA
  use; Chrome warns when the same HTML is opened from disk. The application still
  renders from `data/competitions.data.js`.

## Suggested commits (not run)

1. `Add core date/ICS/eligibility module and unit tests`
2. `Add deadline status, window and edition to schema, validation and data`
3. `Merge duplicate research records and add verified backfill`
4. `Add shareable filter state, ICS exports and public deadline calendar`
5. `Add static competition pages, sitemap, robots, llms.txt and PWA shell`
6. `Add profile, eligibility verdicts and explained recommendations`
7. `Add tracker migration, export/import, compare fit and drawer timeline`
8. `Polish accessibility, print, offline states and project documentation`

The human should commit; the working tree is intentionally dirty, including the
regenerated `docs/`.

## Next three

1. Set the real `siteUrl` (and `contactEmail`/`repoUrl` if available), rerun
   `npm run publish`, and verify canonical/OG URLs and the report links on the
   deployed host.
2. Work the top gaps in `DATA-TODO.md`: IMO, IOI, IPhO, EGMO and the other
   free/worldwide 14–18 competitions. Add an `expected` window only when the
   official page states a month or season; never infer a registration deadline.
3. Run the PWA install/update and offline flow on the real host, then re-run
   `npm run check:links` and `node tools/data-report.mjs --strict` before each
   release.
