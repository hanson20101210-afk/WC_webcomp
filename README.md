# WC WebComp

A minimalist, offline-capable directory of competitions for secondary-school students.
Filter by subject, difficulty, format, team size and age; search, bookmark, compare,
browse an events calendar and read a statistics dashboard. Eleven UI languages and a
dark mode are built in.

No build step, no framework, no CDN: plain HTML, CSS and JavaScript.

## What's inside

- 160+ competitions across 12 subjects, each with an official link, last-verified
  date and sources.
- Filters for subject, difficulty, format, team/individual, worldwide vs regional,
  free entry, and age or school grade (US grade, UK year, Malaysian Form).
- Keyword search, four sort orders, deadline badges with "closes in N days",
  bookmarks, a compare table for up to three competitions and a month calendar.
- A statistics dashboard, light and dark themes, and 11 interface languages.

Dataset snapshot: 7 December 2026. Deadlines change; the site always links to the
official page and the footer shows the last data update.

## Run it

Open index.html directly (works from file://) or serve the folder:

    python -m http.server 8080     # then open http://localhost:8080

## Folder layout

    index.html                    single page shell (hash router)
    assets/css/styles.css         design system
    assets/js/i18n.js             tiny i18n runtime (window.WC)
    assets/js/langs/*.js          one translation pack per language (11)
    assets/js/app.js              router, filtering, views, storage
    data/competitions.data.js     generated copy of the dataset for file:// use
    data/competitions.json        source of truth (generated from research/)
    research/*.json               research batches, one array per subject group
    tools/build-data.mjs          validate + merge research into data/
    tools/check-links.mjs         verify every official URL is reachable
    tools/publish.mjs             build the docs/ folder for GitHub Pages
    docs/                         publishable copy (generated)

## Data pipeline

1. Researchers add entries to a file in research/ (a JSON array).
2. node tools/build-data.mjs merges, validates, de-duplicates and writes
   data/competitions.json plus data/competitions.data.js.
3. node tools/check-links.mjs confirms every official URL still returns 200.
4. node tools/publish.mjs refreshes docs/.

## Entry schema

Every field is required; use "" / null / [] when a fact is unknown.

| field | type | notes |
| --- | --- | --- |
| id | string | kebab-case, unique, stable |
| name | string | official competition name |
| shortName | string | acronym or short label |
| organiser | string | institution running it |
| country | string | organiser country |
| url | string | official page, must be live |
| sourceUrl | string | page the facts were verified on |
| description | string | original summary, <= 280 chars |
| subjects | string[] | keys from the list below, at least one |
| difficulty | "beginner" / "intermediate" / "advanced" / "elite" | |
| format | "online" / "offline" / "hybrid" | |
| team | "individual" / "team" | |
| teamSize | string | free text, e.g. "3-4 students" |
| ageMin / ageMax | int 8-22 or null | eligibility window in years |
| region | "worldwide" / "restricted" | |
| regionNote | string | who can enter when restricted |
| fee | number or null | 0 = free, null = not published |
| feeCurrency | string | ISO code |
| feeNote | string | waivers, per-round costs |
| prizes | string | awards and recognition |
| registrationDeadline | "YYYY-MM-DD" or null | null = TBA / rolling |
| registrationNote | string | timing detail |
| eventDate | "YYYY-MM-DD" or null | contest date |
| resultsDate | "YYYY-MM-DD" or null | results date |
| rounds | string | stages and structure |
| syllabus | string | topics covered |
| pastPapers | [{label, url}] | official links only, max 3 |
| prepHours | int or null | typical preparation time |
| verified | "YYYY-MM-DD" | date the facts were last checked |
| tags | string[] | extra search terms |

Subject keys: mathematics, physics, chemistry, biology, computer-science,
engineering, business-economics, humanities, writing-literature,
debate-public-speaking, arts-design, interdisciplinary.

School-grade filters are derived from the age window:
US grade n ~ age n+5, UK year n ~ age n+4, Malaysian Form 1-5 ~ ages 13-17,
Lower 6 = 18, Upper 6 = 19.

## Adding competitions by hand

research/*.json is the source of truth; data/ is generated. To add one entry,
append an object to the matching research file (or drop a new research/extra.json
array in the folder), then run

    node tools/build-data.mjs             # validate + merge into data/
    node tools/check-links.mjs            # confirm URLs are still live
    node tools/publish.mjs                # refresh docs/

The build script validates every field, de-duplicates ids and URLs, sorts by name
and regenerates data/competitions.json and data/competitions.data.js.

## Publish to GitHub Pages

    node tools/publish.mjs

Then commit docs/ and enable Pages (Deploy from a branch -> /docs).
The docs/ copy is self-contained; index.html, assets/ and data/ are all it needs.

## Languages

English is the base; every other pack mirrors its 192 keys. To add a language,
copy assets/js/langs/en.js, translate the values, register it in i18n.js and add a
<script> tag in index.html. Competition names and descriptions stay in English.

## Notes

- Bookmarks and comparisons live in localStorage (keys wc.saved, wc.compare).
- Closed competitions are dimmed and sorted last, never hidden.
- Dates are shown relative to the visitor's clock; "closes in N days" comes from
  the browser date, so no server is needed.
