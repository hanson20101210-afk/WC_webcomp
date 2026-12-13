# EventCompass

A calm, static directory of competitions for secondary-school students worldwide.
Browse a compact list, filter by subject, eligibility and deadline, search with the
command palette, open a slide-over detail view, save and track entries, compare up
to three, and check the deadline calendar and statistics. Eleven interface
languages and a monochrome dark mode are built in.

No framework, no bundler, no CDN and no runtime dependencies. The interface uses
Geist and Geist Mono, bundled locally, so the site keeps working offline and from
`file://`.

## What is inside

- **167 competitions** across 12 subjects, each with an official link, a verification
  source and the date the facts were checked.
- **Deadline truth**: 43 confirmed deadlines, 1 expected window, 2 rolling registrations and 121 entries
  with no published date. Confirmed shows a countdown; expected shows a muted window;
  rolling and TBA never pretend to be a date.
- Four visible filter dropdowns (Category, Eligibility, Deadline, Fee) plus a More
  popover for difficulty, format, region, entry type and preparation time.
- **Eligibility for me**: optional local profile (age, country, subjects, formats,
  fee ceiling, weekly study time), per-entry verdicts with reasons, and a filter.
- **Tracker**: saved entries move through interested, preparing, registered,
  submitted and result, with notes; export and import JSON.
- **Recommendations** with one explainable reason per entry, a compare table that
  adds eligibility, total cost and fit, and a drawer timeline for known dates.
- **Calendar files**: add one deadline to .ics, download all saved deadlines, or
  subscribe to `docs/deadlines.ics`.
- **Shareable state**: search, filters and sort live in the hash query and survive
  a copied link. Typing is debounced so history is not flooded.
- **Discovery**: sitemap, robots.txt, llms.txt, Open Graph metadata and JSON-LD
  Event where a real start date exists, plus an installable PWA with an offline
  fallback. Per-entry static pages are an opt-in build (`npm run publish:full`).
- Light and dark themes, keyboard focus handling, print styles for My list and
  Compare, and 11 UI languages.

Dataset snapshot: 13 December 2026. Deadlines change; always confirm on the
official page before registering.

## Run it

Open `index.html` directly (this is the file:// path) or serve the folder:

    python -m http.server 8080     # http://localhost:8080

A local server is needed for the service worker and for fetch-based checks, but the
page itself is designed to load from disk.

## Tests and maintenance commands

    npm test                  # unit tests for assets/js/core.js (node --test)
    npm run check:i18n        # all 11 packs match the English key set
    npm run check:links       # re-fetch every official URL
    npm run report            # data coverage, gaps, duplicates, stale dates
    npm run build -- --check  # validate research/ without writing data/
    npm run publish -- --check  # build docs/ in a temp folder and diff it
    npm run publish             # compact docs/ build (29 files)
    npm run publish:full        # add 167 static entry pages (196 files)
    npm run check             # build --check + i18n + link check

Node 20+ is required for the dev scripts. There are no npm dependencies.

## Folder layout

    index.html                     single-page shell (hash router)
    assets/css/styles.css          design system (zinc, cobalt accent, print, PWA)
    assets/fonts/*.woff2           bundled Geist and Geist Mono
    assets/js/i18n.js              tiny i18n runtime (window.WC)
    assets/js/langs/*.js           one pack per language (11)
    assets/js/core.js              pure logic, no DOM (dates, ICS, eligibility, share)
    assets/js/app.js               router, views, filters, storage (one ES5 IIFE)
    data/competitions.json         generated flat dataset
    data/competitions.data.js      generated file:// fallback + site config
    research/*.json                source batches, one array per subject group
    tools/build-data.mjs           validate + merge research into data/
    tools/data-report.mjs          coverage and integrity report
    tools/check-links.mjs          reachability check for every official URL
    tools/deadlines-ics.mjs        build the public deadline calendar
    tools/prerender.mjs            optional static entry-page renderer
    tools/publish.mjs              assemble docs/ for GitHub Pages (compact default)
    tests/core.test.js             node:test unit tests
    docs/                          generated, publishable copy (29 files by default)
    site.config.json               site URL, contact email, repo URL

## Data model

`research/*.json` is the source of truth. The build validates it, merges the
arrays, skips duplicate ids (warning) and writes `data/competitions.json` plus
`data/competitions.data.js`. Never edit `data/` by hand.

Every field is required; use `""`, `null` or `[]` when a fact is unknown.

| field | type | notes |
| --- | --- | --- |
| id | string | kebab-case, unique, stable |
| name | string | official competition name |
| shortName | string | acronym or short label |
| organiser | string | institution running it |
| country | string | organiser country |
| url | string | official home or registration page |
| sourceUrl | string | exact page the facts were checked on |
| description | string | original summary, <= 280 chars |
| subjects | string[] | 12 keys below, at least one |
| difficulty | beginner / intermediate / advanced / elite | |
| format | online / offline / hybrid | |
| team | individual / team | |
| teamSize | string | free text |
| ageMin / ageMax | int 8-22 or null | ages, not grades |
| region | worldwide / restricted | |
| regionNote | string | who is excluded when restricted |
| fee | number or null | 0 = free, null = not published |
| feeCurrency | string | ISO code when a fee exists |
| feeNote | string | waivers, per-round costs |
| prizes | string | awards and recognition |
| registrationDeadline | YYYY-MM-DD or null | only when a status of confirmed allows it |
| deadlineStatus | confirmed / expected / rolling / tba | derived as confirmed or tba when absent |
| deadlineWindow | string | required for expected, e.g. "Mar-Apr 2027" |
| registrationNote | string | timing detail, including why a date is absent |
| eventDate | YYYY-MM-DD or null | contest date, not a guess |
| resultsDate | YYYY-MM-DD or null | |
| edition | string | optional year or label |
| rounds | string | stages and structure |
| syllabus | string | topics covered |
| pastPapers | [{label, url}] | official links only, max 3 |
| prepHours | int or null | typical preparation time |
| verified | YYYY-MM-DD | the date the facts were checked |
| tags | string[] | extra search terms |
| prizeLabel | string | generated by the build, not edited by hand |

### Deadline status rules

- `confirmed` requires an ISO date. It is the only status that shows a countdown,
  appears on the calendar, or goes into the public `.ics` feed.
- `expected` requires a `deadlineWindow` and forbids a `registrationDeadline`.
  The UI shows "Expected · Mar 2027", never a countdown.
- `rolling` and `tba` forbid a registration date.
- A date with a non-confirmed status is a validation error, not a warning.

### Verified policy

- Official site only. An HTTP 200 is necessary but not sufficient; the fact itself
  must be visible on that page.
- `sourceUrl` is the exact page used for the claim. `url` is the official home or
  registration page.
- `verified` is the day the page was checked. Do not bulk-refresh it.
- A month or season goes in `deadlineWindow` with status `expected`; only a stated
  day becomes an ISO date.
- Fees keep their currency and note. No conversion and no "probably free".
- `ageMin` and `ageMax` are ages, not school grades. Region restrictions need a
  note naming who is excluded.

School-grade filters are derived from the age window: US grade n ~ age n+5,
UK year n ~ age n+4, Malaysian Form 1-5 ~ ages 13-17, Lower 6 = 18, Upper 6 = 19.

## Adding or correcting data

1. Add or edit an entry in the matching `research/*.json` array.
2. Confirm the official page yourself and set `sourceUrl` and `verified`.
3. Run `node tools/build-data.mjs`; fix every validation error before continuing.
4. Run `node tools/data-report.mjs` and review coverage and gaps.
5. Run `node tools/check-links.mjs` if URLs changed.
6. Run `node tools/publish.mjs` to rebuild `docs/`.

Duplicate ids are skipped with a warning. Duplicate normalized URLs are kept when
the names differ, because two competitions can share an organiser page. The build
also derives the short prize label used in rows.

## Site configuration and publishing

`site.config.json` holds `siteName`, `siteUrl`, `description`,
`contactEmail` and `repoUrl`.

- `siteUrl` must be the real deployed URL (no `example.com`, `localhost` or
  placeholder). `publish` refuses to write `docs/` until it is set.
  `--allow-placeholder` builds anyway with a loud warning, for local preview.
- If `contactEmail` is set, the drawer's correction link opens a pre-filled mail
  draft. Otherwise, if `repoUrl` is set, it opens a pre-filled issue. With neither,
  the drawer only shows the verification note; no address is invented.
  **TODO:** set `contactEmail` or `repoUrl` so the correction and suggestion
  actions appear; both are empty in the current checkout.
- `publish` writes the compact build by default: the app shell, assets, data,
  `deadlines.ics`, `404.html`, `.nojekyll`, manifest, service worker,
  a home-only `sitemap.xml`, `robots.txt` and `llms.txt`. That is 29 files, so
  the publish folder stays under GitHub's 100-file drag-and-drop limit.
  `--check` builds into a temp folder and diffs `docs/`.
- `publish --prerender` (or `npm run publish:full`) adds the 167 static
  `/c/<id>/` entry pages, their sitemap URLs and per-entry `llms.txt` links,
  for 196 files. Use it for git-based deploys or hosts that accept that many
  files. The app itself works identically in both modes.

To deploy: set `siteUrl`, run `npm run publish`, commit `docs/`, and enable Pages
(Deploy from a branch -> `/docs`). The site needs no server code.

## Languages

English is the base pack; the other ten mirror its 314 keys. To add a language,
copy `assets/js/langs/en.js`, translate the values, register it in `i18n.js` and
add a `<script>` tag in `index.html`. Competition names and descriptions stay in
English. Use `{name}`, `{n}` and `{date}` placeholders; never concatenate
translated fragments. `npm run check:i18n` fails on missing or extra keys.

## Local storage and privacy

Everything personal stays in this browser:

- `wc.profile.v1` - optional age, country, subjects, formats, fee ceiling, hours.
- `wc.saved.v2` - tracker objects (id, status, notes, updatedAt). Legacy string
  arrays in `wc.saved` are migrated once on boot.
- `wc.compare`, `wc.lang`, `wc.theme` - small preferences.

There are no accounts, cookies, analytics or runtime network calls. Clearing site
data clears the profile and tracker, so use Export before clearing.

## Notes and known limits

- 121 entries still have no published deadline; they are TBA, not hidden. A wrong
  date is worse than no date.
- 83 entries have no published fee; the UI says "Not published" rather than free.
- Some eligibility pages publish grades rather than ages; age windows are left
  empty when the conversion would be a guess.
- The service worker caches assets; bump `CACHE` in `sw.js` when shipping new
  assets so returning visitors get the new data.
- Date formatting uses `Intl` with a fallback; weeks start on Monday.
- `docs/` is generated. Do not edit it by hand. The default build is compact;
  use `npm run publish:full` only when you explicitly want the SEO entry pages.
