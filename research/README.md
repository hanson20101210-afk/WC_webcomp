# EventCompass — research data contract (READ CAREFULLY)

You are one of several researchers building the dataset for a static website that lists
competitions open to secondary-school students worldwide (roughly ages 11–19).
Today is **2026-12-07** (Asia/Kuala_Lumpur). The site's next cycle is 2027, with some
late-2026 events still open.

## Output
Write a **JSON array** (no markdown fences, no comments) to the file named in your task,
inside the `research/` folder of the workspace. Validate it parses (e.g.
`node -e "const d=require('./research/FILE.json'); console.log(d.length)"`).
Your final reply must be short: file path, entry count, and any competitions you dropped
because you could not verify an official URL.

## Hard rules
1. **Verify every `url` with `web_fetch` and require HTTP 200.** The URL must be the
   competition's official home / information / registration page — not Wikipedia, not a
   news article, not a third-party list. `sourceUrl` is the exact page you used to confirm
   eligibility/fee/dates (may equal `url`).
2. If you cannot verify an official URL, **drop the competition**. Never invent or guess a URL.
3. **Do not guess deadlines.** A date may only be set if you saw it on an official page for
   the *next* edition (>= 2026-12-08). Otherwise set it to `null` and explain the cycle in
   `registrationNote` (e.g. "2026 round closed Sep 2026; 2027 dates TBA — typically opens Sep").
4. Only secondary-school competitions. Exclude university/undergraduate contests.
   A competition qualifies if at least some 13–18 year olds may enter.
5. No duplicates and no near-duplicates: one entry per distinct competition/programme.
   If something is a multi-subject programme (e.g. a science fair), put it in the
   interdisciplinary researcher's file, not yours.
6. Write descriptions yourself — 1–2 factual sentences (<= 280 chars), no marketing language,
   no copied text.
7. Prefer nationwide/international and well-established competitions; include a few strong
   regional ones only if they are genuinely open to international students.
8. Mark `region`: "worldwide" if any eligible student anywhere can enter (online or via
   local test centres / national qualifying rounds open to internationals), otherwise
   "restricted" with a precise `regionNote` ("US citizens/permanent residents only").
9. `ageMin`/`ageMax`: inclusive ages, clamped to 11–19. Use null if genuinely unrestricted
   within secondary school.
10. `fee`: number in `feeCurrency` (use 0 if free). If the fee varies by country/round,
    give the individual-entry fee in USD/EUR/GBP and explain in `feeNote`.

## Subjects (use these exact keys)
mathematics, physics, chemistry, biology, computer-science, engineering,
business-economics, humanities, writing-literature, debate-public-speaking,
arts-design, interdisciplinary

## Difficulty (exact values)
- **beginner** — accessible with little prep, low selectivity, good first competition.
- **intermediate** — solid student, some prep or school-level selection.
- **advanced** — strong students, competitive national selection or high cutoff.
- **elite** — national-team level / top percentile internationally.

## Format / team
- format: "online" | "offline" | "hybrid"
- team: "individual" | "team" (use "team" when entry is by team; teamSize free text like "2–4")

## Exact object shape (every field required, use "" / null / [] when unknown)
{
  "id": "kebab-case-unique",
  "name": "Official full name",
  "shortName": "Common short name",
  "organiser": "Organisation or institution",
  "country": "International" | "United States" | ...,
  "url": "https://official-site-or-page",
  "sourceUrl": "https://page-used-to-verify",
  "description": "1-2 factual sentences, original wording.",
  "subjects": ["mathematics"],
  "difficulty": "intermediate",
  "format": "hybrid",
  "team": "individual",
  "teamSize": "",
  "ageMin": 13,
  "ageMax": 18,
  "region": "worldwide",
  "regionNote": "",
  "fee": 0,
  "feeCurrency": "USD",
  "feeNote": "Free to enter",
  "prizes": "Certificates and medals; top scorers invited to the national team selection.",
  "registrationDeadline": null,
  "registrationNote": "Annual; 2026 round closed. 2027 dates TBA — school registration usually opens in September.",
  "eventDate": null,
  "resultsDate": "",
  "rounds": "1 written round, 90 minutes",
  "syllabus": "Number theory, algebra, geometry, combinatorics at school level.",
  "pastPapers": [{"label": "Official past papers", "url": "https://..."}],
  "prepHours": 30,
  "verified": "2026-12-07",
  "tags": ["school", "written"]
}

`pastPapers` must contain only official links (otherwise []), max 3.
`prepHours`: integer estimate for a motivated student.
`registrationDeadline`, `eventDate`, `resultsDate`: "YYYY-MM-DD" or null / "".