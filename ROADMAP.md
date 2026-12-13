# EventCompass — what to build next

A review of the current codebase, plus a prioritised roadmap for turning a strong
directory into a product people return to.

---

## Implementation status — 2026-12-10

Tiers 0-2 were implemented in the order below; this section records what shipped
without deleting the original plan. Tier 3 and Tier 4 were not started.

- **Tier 0** — data report, `deadlineStatus`/`deadlineWindow`/`edition`,
  duplicate merge, and a small verified backfill are done. The 60-80-entry backfill
  and the 40-60 new entries were not attempted: only facts confirmed on an official
  page were written. See `DATA-TODO.md`.
- **Tier 1** — .ics per entry, the public deadline calendar, shareable filter state,
  static per-entry pages, sitemap/robots/llms.txt, PWA, report links, new filters
  and the listed polish are done.
- **Tier 2** — profile, eligibility verdicts, tracker with export/import,
  explainable recommendations, compare fit and the drawer timeline are done.
- **Tier 3-4** — prep guides, outcomes, team finder, newsletter, school tools, API,
  accounts and monetisation are deliberately out of scope for this round (see §8).
- Current data snapshot: 167 entries, 43 confirmed deadlines, 1 expected, 2 rolling, 121 TBA;
  fee known for 84. Unit tests, i18n parity and the publish diff are part of the
  check suite.
- The roadmap's old 90%/80% coverage target is not met and was not lowered; it
  remains the next data milestone.

## 1. Where it stands

The foundation is genuinely good and unusually coherent for a no-build static site:

- **Design** — calm zinc/cobalt system, one accent, bundled Geist, dark mode,
  a slide-over detail drawer, keyboard command palette. It looks editorial rather
  than like a database dump, which is a real differentiator.
- **Working surface** — search, 5 filter popovers, removable chips, 5 sort orders,
  pagination, calendar, stats, saved list, 3-way compare, 11 UI languages.
- **Data plumbing** — `research/*.json` → `tools/build-data.mjs` (validation,
  dedupe, prize labels) → `data/competitions.json` + a file:// fallback →
  `tools/publish.mjs` for GitHub Pages. This is better than most side projects.
- **Accessibility basics** — skip link, focus-visible rings, aria-live counts,
  keyboard row activation, restored focus. Better than average.

So the question is not "is there anything missing?" — plenty is missing — but
"which additions compound?"

---

## 2. The three structural gaps

### Gap 1 — The data undercuts the promise (most important)

The site says "find your next competition" and ships a deadline calendar, but the
dataset does not support a deadline product yet:

| Field | Missing / empty | Coverage |
| --- | --- | --- |
| `registrationDeadline` | 127 of 164 | **23%** |
| `fee` | 82 of 164 | 50% |
| `eventDate` | 109 of 164 | 34% |
| `pastPapers` | 148 of 164 | 10% |
| `resultsDate` | 160 of 164 | 2% |
| `teamSize` | 86 of 164 | 48% |
| `ageMin` / `ageMax` | 64 / 24 | 61% / 85% |

Only 37 competitions appear on the calendar. A visitor who lands on "Calendar"
in December sees a nearly empty grid; the "closes in N days" badge — the best
thing on the browse page — appears on a quarter of rows. Any feature built on
dates (reminders, digests, timelines) will feel hollow until this changes.

**Also a positioning problem:** the UI has Malaysian Form 1–5 / Lower 6 / Upper 6
filters and Bahasa Melayu + Chinese packs, but the dataset has **0 Malaysian
competitions** and only 19 countries (US 58, International 48, UK 22, Canada 12,
Singapore 3). The product is locally dressed but globally sourced.

### Gap 2 — It is invisible and unshareable

- Hash routing (`#/c/id`) means every competition is the *same* URL to a search
  engine. There are no per-entry titles, descriptions, canonical URLs, Open Graph
  tags, JSON-LD, `sitemap.xml`, `robots.txt`, or `llms.txt`.
- Sharing a competition produces a generic link card. Pasting a filtered view is
  impossible: `q`, filters and sort live only in memory.
- No analytics at all, so there is no way to know which filters or entries people
  actually use.

This caps acquisition and makes the catalog invisible to the exact searches
("math olympiad for Form 4", "free writing competition 2027") it could win.

### Gap 3 — There is no reason to come back

Bookmarks are localStorage-only, with no reminder, no email, no account, no
"what changed" feed. The calendar is read-only. Nothing creates a return visit
between "I found it" and "the deadline".

---

## 3. Roadmap

Ordered by leverage per unit of effort. Effort assumes one developer.

### Tier 0 — Fix the data flywheel first (1–2 weeks)

| # | Item | Why | Effort |
| --- | --- | --- | --- |
| 0.1 | `tools/data-report.mjs`: per-field completeness table, stale `verified` dates, upcoming-deadline coverage, duplicate-name fuzz check; fail CI below thresholds | You cannot improve coverage you cannot see | 1 day |
| 0.2 | Add `deadlineStatus: confirmed \| expected \| rolling \| tba` and `deadlineWindow` (e.g. "Mar–Apr 2027") | Turns 127 TBA rows into "Expected Mar 2027" instead of a blank | 1 day + backfill |
| 0.3 | Backfill the 60–80 most important competitions; prioritise anything free, worldwide and secondary-level | Deadline coverage is the product | ongoing |
| 0.4 | Add **40–60 missing major global entries** and close deadline gaps in the existing 164 (no regional pivot this round — see §8) | Deadline coverage is the product; breadth first | 1 week research |
| 0.5 | Record edition/year (`edition: "2027"`) and link prior editions | Enables "expected dates" from history, and an archive | schema change |

Minimum target before promoting the site: **90% of open competitions have a
confirmed or expected deadline; 80% have a fee.**

### Tier 1 — Utility features, all possible with no backend (2–3 weeks)

| # | Feature | How | Why |
| --- | --- | --- | --- |
| 1.1 | **Add to calendar (.ics)** per competition + "download all saved" | Generate `BEGIN:VEVENT` text in JS (`DTSTART;VALUE=DATE`, `SUMMARY`, `URL`, `DESCRIPTION`), `Blob` + `a[download]` | Highest-value feature for a deadline site; converts browsing into a commitment |
| 1.2 | **Subscribe to a deadline calendar** | Generate `docs/deadlines.ics` at publish time from the JSON; users add the URL to Google/Apple Calendar | Recurring, zero-maintenance touchpoint — this is the retention hack |
| 1.3 | **Shareable filter state** | Sync `q`, `filters`, `sort` to `location.search` (or the hash query); "Copy link" button; `navigator.share` on mobile | Enables counselor→student, friend→friend sharing; also makes tests reproducible |
| 1.4 | **Static per-competition pages** | At publish time, render `/c/<id>/index.html` from the JSON with title, meta description, canonical, OG/Twitter tags, JSON-LD `Event`, and a JS redirect/link into the drawer | SEO + link previews without a framework |
| 1.5 | **sitemap.xml, robots.txt, llms.txt** | Emit in `publish.mjs` | Discovery; `llms.txt` is a cheap AI-era win |
| 1.6 | **PWA** | `manifest.webmanifest` + tiny service worker caching the shell, `data/competitions.json` and fonts; add `beforeinstallprompt` handling | It is already offline-capable from file://; finish the story so it is installable |
| 1.7 | **Working "report an error"** | Replace the static disclaimer with `mailto:` or a GitHub issue URL prefilled with id, name, `verified` date and a short body; add a "suggest a competition" link | Trust + a data contribution channel |
| 1.8 | **New filters from data you already have** | `prepHours` ("≤20 h"), country, online-only, team size; presets ("Free + worldwide + my age"); eligibility badge on rows ("Eligible for you") | Uses fields that are currently only displayed, not searchable |
| 1.9 | **Fix the small stuff** (see §6) | Weekday headers, palette search parity, focus trap, dead keys | Polish that users feel |

### Tier 2 — Personalisation and tracking (2–4 weeks)

| # | Feature | Notes |
| --- | --- | --- |
| 2.1 | **"For me" setup** — grade, country, subjects, format, budget, weekly hours | 3-step dialog, stored in localStorage; drives a personalised home ("Closing soon for you", "New this month") |
| 2.2 | **Eligibility checker** | Per competition: Eligible / Likely / Not eligible, with reasons (age window, region restriction, team requirement). This is the difference between a filter and an answer |
| 2.3 | **Application tracker** | Status per saved competition (Interested → Preparing → Registered → Submitted → Result), notes, checklist, per-stage dates; export/import JSON. No backend needed, high retention |
| 2.4 | **Compare that decides** | Add eligibility, total cost, prep hours, "commitment" and a simple "fit" score; allow compare from the command palette; shareable compare link |
| 2.5 | **Explainable recommendations** | Content similarity on subject overlap, age window, fee, format, difficulty; show *why* ("same subject, also free, closes later"). Avoid fake "students also viewed" without data |
| 2.6 | **Timeline view** | Per competition: registration → rounds → event → results, with "you are here". Only worth building once `eventDate` coverage improves |

### Tier 3 — Content, community and growth (4–8 weeks)

- **Prep guides** — "How to prepare in 20 hours", syllabus breakdowns, past-paper
  archives (only 16 entries have papers today), reading lists. This is the SEO
  engine and the reason to return between deadlines.
- **Outcome notes** — short, moderated "I competed, here is what it was like"
  plus actual prep hours and difficulty votes. Feeds data quality and trust.
- **Team finder** — a lightweight board per team competition (69 of 164 are team
  events). Start with a Google Form + Sheet + manual moderation; build later only
  if used.
- **Changelog / "new this week"** — generate a diff of `competitions.json` from git
  and publish it. Very cheap, very sticky, and proves the "verified" claim.
- **Newsletter** — weekly "closing in 14 days" digest for a saved profile. Needs a
  backend or a service (Buttondown/Formspree); start with the static "This week"
  page + RSS.
- **School/counselor tools** — class eligibility check, printable shortlist,
  embeddable widget (`<iframe>`) for school sites. Natural B2B wedge.

### Tier 4 — Platform plays (only after the above works)

- **Public JSON API** (`/api/competitions.json`, filters, CORS) and an **MCP server**
  exposing `search_competitions` / `get_competition` so AI assistants and school
  tools can query the verified catalog. The data is static and structured — this
  is unusually cheap for the differentiation it buys.
- **Accounts + sync** (Supabase/Firebase) once tracker usage proves retention.
- **Monetisation** — clearly-labelled sponsored listings, school subscriptions for
  counselor tools, affiliate prep resources. Do **not** sell ranking: the entire
  brand is "verified and neutral".

---

## 4. Schema additions worth making now

Small additions that unlock whole features later:

```jsonc
{
  "deadlineStatus": "confirmed",      // confirmed | expected | rolling | tba
  "deadlineWindow": "Mar–Apr 2027",   // shown when no exact date
  "edition": "2027",
  "eligibleCountries": ["MY", "SG"],  // [] = worldwide; better than binary region
  "schoolLevel": ["upper-secondary"], // lower | upper | either
  "language": ["en"],                 // contest language(s)
  "requires": ["teacher-nomination"], // nomination | portfolio | team | school
  "timezone": "Asia/Kuala_Lumpur",   // for deadlines shown as timestamps
  "lastChecked": "2026-12-07",       // vs "verified": first verified
  "changedAt": "2026-12-07"          // powers the changelog
}
```

Keep `region` for the existing filter, derive it from `eligibleCountries`.

---

## 5. Engineering: how to scale the codebase

1. **Split `assets/js/app.js` (1,298 lines).** Suggested modules:
   `core/date.js`, `core/filter.js`, `core/sort.js` (pure, testable),
   `store.js` (state + localStorage), `views/*.js`, `router.js`, `main.js`.
   Keep ES5/no-build if you like, but separate files and load order.
2. **Test the pure core with `node --test`** — deadline boundaries (today,
   tomorrow, 30/31 days, closed), grade-window maths, multi-token search,
   filter combinations, i18n fallback. These are the bugs users actually hit.
3. **Add Playwright smoke tests** — browse → filter → drawer → save → compare →
   calendar → language switch → dark mode → mobile viewport. Run on CI.
4. **GitHub Actions** — build-data `--check`, `check-i18n`, a weekly
   `check-links`, `publish` drift check (regenerate and fail if `docs/` differs),
   Lighthouse budget, deploy.
5. **Accessibility** — focus trap + `inert` background for the drawer and palette
   (`aria-modal="true"` is currently a promise the DOM does not keep); aria-labels
   on calendar days with event counts; `<noscript>` fallback; 200% zoom and
   keyboard-only pass.
6. **Privacy-friendly analytics** — Plausible/Umami or a tiny self-hosted counter;
   events: filter used, drawer open, outbound click, save, compare, .ics download.
   Without this, the next roadmap is guesswork.

---

## 6. Bugs and rough edges found while reading

- **Calendar weekday headers are hardcoded English** (`["Mon"…"Sun"]` in
  `renderCalendar`) even when the UI is Chinese/Malay/Japanese. Localise with
  `toLocaleDateString(locale(), { weekday: "short" })` over a fixed week.
- **Command palette searches less than the main search** — only name, organiser
  and country, so a subject or tag query works on Browse but not in ⌘K. Reuse
  `haystack()`.
- **"Report an error" is not a link** — `detail.report` is a disclaimer; there is
  no way to report anything. This is the cheapest trust win available.
- **`aria-modal` without a focus trap** — tabbing escapes into the page behind
  the drawer. Add a trap and `inert` on `#view`.
- **~35 unused i18n keys** (`hero.t1/t2`, `status.*`, `card.*`, `detail.back`,
  `filters.title/close`, `compare.name/limit/none`, …) are carried by all 11 packs;
  `check-i18n` only checks parity, so they never get removed. Prune before adding
  language #12.
- **"Open now" counts everything with a future deadline** (including July 2027),
  which overstates urgency. Split into "open now" and "upcoming", or rename.
- **Four duplicate ids and one shared-URL pair in `research/`**
  (`international-linguistics-olympiad`, `scholastic-art-writing-awards`,
  `blue-planet-awareness-contest`, `ethics-olympiad`) are silently skipped by
  `build-data.mjs`. The research files still claim entries that never reach the
  site — clean the source so the folder is the single countable truth.
- **`docs/` is generated but committed** with no drift check; it can silently
  disagree with `assets/`.
- **No OG/canonical/JSON-LD/sitemap/manifest/service worker** anywhere.
- Minor dead code: `total`/`open`/`subjects` in `browseHTML()` are computed and
  unused; `var dow = [t("calendar.today")]` is unused.

---

## 7. A realistic 30-day sprint

**Week 1 — data**
- `data-report.mjs` + thresholds; add `deadlineStatus`/`deadlineWindow`.
- Backfill deadlines for the 50 most-visited-looking entries (free, worldwide).
- Add 10 missing global entries as a pilot; measure whether they get click-through. (No Malaysian batch this round.)

**Week 2 — utility**
- .ics export (single + saved), published `deadlines.ics`.
- Query-string filter state + Copy link + `navigator.share`.
- Fix weekday localisation, palette parity, report link.

**Week 3 — distribution**
- Prerender `/c/<id>/` pages with OG + JSON-LD; sitemap, robots, llms.txt.
- PWA manifest + service worker; install test on Android/iOS.
- Analytics + outbound-click events.

**Week 4 — retention**
- "For me" profile + eligibility badge; tracker MVP with export/import.
- Ship changelog page from `competitions.json` git diff.

Then measure for a month: outbound clicks per session, saves, .ics downloads,
return visits, and which filters are actually used. Let those numbers pick
Tier 2 vs Tier 3.

---

## 8. Positioning: pick the wedge

**Decision (2026-12-09): stay a global directory for Tiers 0–2.** Revisit the
Malaysia wedge only after the utility features ship. The analysis below is kept
for that later decision, not as an instruction for this round.

Three coherent directions — do not try all three at once:

1. **"The deadline layer for Malaysian secondary students."** Own the local niche:
   Malaysian olympiads, SPM/IGCSE/STPM alignment, BM/Chinese, school counselors,
   a class shortlist tool. Small market, but you can be the default. The existing
   UI already points here — the data does not.
2. **"The verified global catalog with an API."** Needs 800–1,000 entries and a
   freshness operation; hard solo, but the API/MCP angle is defensible.
3. **"The competition prep OS."** Tracker + guides + team finder + outcomes.
   Highest retention, most content work.

Recommendation: **start with (1), keep (2) as distribution, and let (3) grow out
of the tracker.** A global directory with 164 entries competes with established
sites; a Malaysian deadline + eligibility tool with 60 well-covered entries has
no real competitor. The design is already better than theirs — the data and the
distribution are what is missing.
