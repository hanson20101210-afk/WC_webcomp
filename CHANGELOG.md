# Changelog

## 0.2.2 — 2026-12-13

### Restore and rebrand

- Restored the pre-friend single-page app in the repository root from the last
  published `docs/index.html`, and removed the standalone demo shell and its two
  font files from the root.
- Renamed the site to EventCompass across the shell, the 11 language packs,
  tools, PWA manifest and service-worker cache, favicon and generated site
  configuration. The monogram is now `EC`.
- Site URL, canonical, Open Graph and JSON-LD URLs now use the `eventcompass`
  path; downloaded calendar and saved-list filenames follow the new name.

### Fixes

- Native select options now follow the active colour scheme, fixing white-on-white
  hover text in the profile country and entry dropdowns in Firefox light mode.
  Language and sort options also get an explicit ink colour.

### Data

- Added the Canadian Astronomy and Astrophysics Olympiad (`caao`) and the
  Harvard-MIT Chemistry Olympiad (`hmcho`), both verified against their official
  pages on 2026-12-13.
- Corrected the Canadian Mathematical Olympiad and European Physics Olympiad
  records to their current official organisers and URLs. The catalogue now holds
  167 competitions: 43 confirmed deadlines, 1 expected window, 2 rolling and
  121 TBA.

## 0.2.1 — 2026-12-10

### Publishing

- `publish` now emits a compact 29-file `docs/` build by default: the single-page
  app, assets, data, `deadlines.ics`, manifest, service worker, home-only sitemap,
  robots and `llms.txt`. This keeps the publish folder under GitHub's 100-file
  drag-and-drop limit.
- Static per-entry pages are opt-in with `publish --prerender` or
  `npm run publish:full` (194 files, 165 `/c/<id>/` pages, full sitemap and llms
  links). The app works identically in both modes.
- Documented the trade-off in `README.md` and `IMPLEMENTATION.md`.

## 0.2.0 — 2026-12-10

Tiers 0-2 of the roadmap: trustworthy deadlines, a reason to return, and indexable
pages. No Tier 3/4 work and no redesign.

### Data

- Added `deadlineStatus` (confirmed / expected / rolling / tba),
  `deadlineWindow` and `edition`, with build-time validation. Confirmed requires
  a date; expected requires a window and no date; rolling and tba forbid a date.
- Merged four duplicate ids and one shared-URL pair in `research/`; the build now
  skips underscore-prefixed scratch files.
- Verified backfill: World Economics Cup, RACI ICQ, SEAMO, NZIBO and USABO now
  carry confirmed dates; COCI and World Scholar's Cup are marked rolling; the
  Australian Science Olympiads general entry gained its 2027 exam window; and the
  free Learning to Be Heard Challenge (ages 14-18, closes 10 January 2027) joined
  the catalogue. Confirmed deadlines: 37 -> 43 of 165. Fees known: 83 -> 84.
- `tools/data-report.mjs` prints per-field coverage, deadline status and months,
  stale dates, duplicates and the ten largest gaps; `--strict` fails only on
  integrity errors.

### Deadline utility

- Per-entry "Add to calendar" and "Download all saved deadlines" (.ics), with
  stable UIDs, escaping, 75-octet folding, CRLF and all-day events.
- `docs/deadlines.ics`: confirmed future deadlines, plus a footer subscribe link.
- Shareable hash state for search, filters, sort and the eligibility switch, with a
  copy/share button and 300 ms debounced `history.replaceState`.
- Report/correction links driven by `site.config.json`; no invented address.
- Preparation-time and country filters; deadline status includes expected and
  rolling.

### Discovery

- Static `docs/c/<id>/index.html` pages with title, description, canonical,
  Open Graph/Twitter, JSON-LD Event only when a real date exists, facts, official
  link and a link to the drawer.
- `sitemap.xml`, `robots.txt`, `llms.txt`, `manifest.webmanifest` and a shell
  service worker with navigation fallback.
- `publish` refuses a placeholder `siteUrl`; `--check` diffs a temp build.

### Personal layer

- Optional profile (age, country, subjects, formats, fee ceiling, weekly hours) and
  eligibility verdicts with reasons; "Eligible for me" filter and row badge.
- Tracker with statuses and notes, grouped My list, next deadline, JSON export and
  import with validation and merge.
- Explainable recommendations, compare rows for eligibility/cost/fit, and a drawer
  timeline for known dates.

### Polish

- Focus trap and `inert` for drawer and palette, focus return, skip link, labeled
  icon buttons, aria-expanded state.
- Offline banner, empty/error/not-found states, print styles for My list and
  Compare, localized Monday-first weekday headers.
- `core.js` now owns date and deadline math (local calendar days, no UTC off-by-one),
  ICS building, eligibility, recommendations and share serialization, with unit
  tests.
- README rewritten; `DATA-TODO.md` records candidates that could not be verified.
