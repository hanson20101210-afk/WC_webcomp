# Data TODO

Candidates checked while backfilling on 9-10 December 2026 that could not be
written as a confirmed deadline without guessing. Re-check the official page before
adding a date; a month or season belongs in `deadlineWindow` with status
`expected`, never in `registrationDeadline`.

| candidate | what the official page says | why it is not a deadline |
| --- | --- | --- |
| Biology Challenge (UKBC) | 2027 competition runs 28 Apr-12 May; registration opens 23 Feb 2027 | No closing date is published |
| British Biology Olympiad (UKBC) | 2027 competition runs 15-25 Jan; registration opened 1 Oct 2026 | No closing date is published |
| Intermediate Biology Olympiad (UKBC) | 2027 competition runs 4-18 Jun; registration opens 17 Apr 2027 | No closing date is published |
| Australian Science Olympiads | 2027 exams run 26-29 Jul; registrations open in early 2027 through schools | No closing date; students cannot register directly |
| NACLO | 2027 Open Round 28 Jan, Invitational 18 Mar; registration opened 12 Oct 2026 | No closing date is published |
| AAPT PhysicsBowl | 2027 registration opens in December 2026 | No 2027 deadline; the 23 Feb 2026 date belongs to the 2026 contest |
| JASNA Essay Contest | 2027 topic appears Nov 2026; submissions open Feb 2027 | No closing date yet |
| Immerse Education Essay Competition | 2027 round closed 25 Oct 2026, results 9 Nov 2026 | Next cycle dates not published |
| Learning to Be Heard Challenge | Added as its own entry, closes 10 Jan 2027 | Done; listed here so the URL is not confused with the essay competition |
| Cambridge Re:think Essay Competition | Prior-cycle dates only | 2027 dates not published |
| Citizen Entrepreneurship Competition | Prior-cycle dates only | 2027 dates not published |
| Breakthrough Junior Challenge | 2026 submission period has ended; popular vote from 24 Nov | 2027 cycle not open |
| International Economics Olympiad | 2027 regulations and country list exist | No international date or registration deadline seen |
| International Psychology Olympiad | 2027 application page says July 2027; deadline field is blank | No date published |
| Ethics Olympiad | 2027 senior events run Feb-May by region | No registration closing date |
| Math League | High-school registration closed 30 Sep 2026; late entries accepted; contests Jan-Mar 2027 | No single clean deadline; late acceptance is not a new date |
| World Scholar's Cup | 2026-27 registration open; rounds Dec 2026-Jan 2027 | No single closing date; marked rolling |
| USABO 2028 | Registration opens 2 Aug 2027 | Outside the current cycle; 2027 deadline is already recorded as closed |
| FIRST Robotics / FTC | Registrations and costs vary by region and event | No global date |
| Queen's Commonwealth Essay Competition | The old royalcwsociety.org URL returned 404 | Re-find the current official page before touching the entry |

## Process notes

- Web search/fetch tools were unavailable in this session; pages were fetched with
  `curl` and Node `fetch`. Re-check with a normal browser before publishing.
- A 200 response is necessary but not sufficient. Read the page text around the
  date; do not infer a 2027 date from a 2026 cycle.
- `docs/deadlines.ics` only includes confirmed, future deadlines. Expected and
  rolling entries intentionally do not appear there.
