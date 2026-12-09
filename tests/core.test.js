"use strict";
const test = require("node:test");
const assert = require("node:assert");
const C = require("../assets/js/core.js");

test("day arithmetic is local-calendar based", () => {
  assert.equal(C.daysUntil("2026-12-07", "2026-12-07"), 0);
  assert.equal(C.daysUntil("2026-12-08", "2026-12-07"), 1);
  assert.equal(C.daysUntil("2026-12-06", "2026-12-07"), -1);
  assert.equal(C.daysUntil("2027-01-01", "2026-12-31"), 1);
  assert.equal(C.daysUntil("2028-03-01", "2028-02-29"), 1);
  assert.equal(C.daysUntil("2026-11-02", "2026-11-01"), 1);
  assert.equal(C.daysUntil("2026-02-30", "2026-02-01"), null);
  assert.equal(C.daysUntil("nope", "2026-12-07"), null);
});

test("deadlineState covers every status and boundary", () => {
  const today = "2026-12-07";
  assert.equal(C.deadlineState({ registrationDeadline: "2026-12-07" }, today).status, "soon");
  assert.equal(C.deadlineState({ registrationDeadline: "2026-12-07" }, today).days, 0);
  assert.equal(C.deadlineState({ registrationDeadline: "2026-12-08" }, today).status, "soon");
  assert.equal(C.deadlineState({ registrationDeadline: "2026-12-06" }, today).status, "closed");
  assert.equal(C.deadlineState({ registrationDeadline: "2027-06-01" }, today).status, "open");
  assert.equal(C.deadlineState({ deadlineStatus: "expected", deadlineWindow: "Mar 2027" }, today).status, "expected");
  assert.equal(C.deadlineState({ deadlineStatus: "rolling" }, today).status, "rolling");
  assert.equal(C.deadlineState({}, today).status, "tba");
  assert.equal(C.deadlineState({ deadlineStatus: "confirmed" }, today).status, "tba");
});

test("ICS escaping and folding respect RFC 5545", () => {
  assert.equal(C.icsEscape("a,b;c\\d\ne"), "a\\,b\\;c\\\\d\\ne");
  const folded = C.foldLine("x".repeat(200));
  assert.ok(folded.length > 1);
  assert.ok(folded.every((line) => Buffer.byteLength(line, "utf8") <= 75));
  assert.ok(folded.slice(1).every((line) => line.startsWith(" ")));
  const ics = C.buildICS([{ uid: "imo@wcwebcomp", date: "2027-03-15", stamp: "2026-12-09", summary: "IMO registration deadline", description: "Line one\nLine two", url: "https://www.imo-official.org/" }], { name: "Test" });
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270315\r\n"));
  assert.ok(ics.includes("DTEND;VALUE=DATE:20270316\r\n"));
  assert.ok(ics.includes("SUMMARY:IMO registration deadline\r\n"));
  assert.ok(ics.includes("DESCRIPTION:Line one\\nLine two\r\n"));
  assert.ok(ics.includes("UID:imo@wcwebcomp\r\n"));
  assert.ok(!ics.includes("\n\n"));
});

test("share state round-trips and ignores unknown keys", () => {
  const state = { q: "math bowl", subject: ["mathematics", "physics"], difficulty: ["advanced"], sort: "name" };
  const encoded = C.serializeShare(state, { sort: "deadline" });
  const back = C.parseShare("?" + encoded + "&evil=1");
  assert.deepEqual(back.subject, ["mathematics", "physics"]);
  assert.deepEqual(back.difficulty, ["advanced"]);
  assert.equal(back.q, "math bowl");
  assert.equal(back.sort, "name");
  assert.equal(back.evil, undefined);
  assert.equal(C.serializeShare({ sort: "deadline" }, { sort: "deadline" }), "");
});

test("eligibility explains age, region and fee", () => {
  const entry = { ageMin: 14, ageMax: 18, region: "restricted", regionNote: "US citizens only", fee: 30, feeCurrency: "USD" };
  const no = C.eligibility({ age: 13, country: "Canada", maxFee: 100 }, entry);
  assert.equal(no.verdict, "not-eligible");
  assert.ok(no.reasons.some((r) => r.key === "elig.ageBelow"));
  const check = C.eligibility({ age: 15, country: "Canada", maxFee: 10 }, entry);
  assert.equal(check.verdict, "check");
  assert.ok(check.reasons.some((r) => r.key === "elig.regionCheck"));
  assert.ok(check.reasons.some((r) => r.key === "elig.fee"));
  const yes = C.eligibility({ age: 15, country: "Canada", maxFee: 100 }, { ageMin: 14, ageMax: 18, region: "worldwide", fee: 0 });
  assert.equal(yes.verdict, "eligible");
  assert.equal(C.eligibility(null, entry).verdict, "unknown");
});

test("recommendation is deterministic and explainable", () => {
  const profile = { age: 16, subjects: ["physics"], formats: ["online"], maxFee: 0 };
  const a = { id: "a", name: "A", subjects: ["physics"], ageMin: 14, ageMax: 18, fee: 0, format: "online", registrationDeadline: "2026-12-20" };
  const b = { id: "b", name: "B", subjects: ["art"], ageMin: 14, ageMax: 18, fee: 50, format: "offline" };
  const ra = C.recommendation(profile, a, "2026-12-07");
  const rb = C.recommendation(profile, b, "2026-12-07");
  assert.ok(ra.score > rb.score);
  assert.equal(ra.reasonKey, "rec.subject");
  assert.deepEqual(C.rankRecommendations(profile, [b, a], "2026-12-07", 3).map((x) => x.entry.id), ["a", "b"]);
});

test("eligibility handles team, missing age and named region", () => {
  const teamOnly = { ageMin: 14, ageMax: 18, team: "team", region: "worldwide", fee: 0 };
  const teamVerdict = C.eligibility({ age: 16, country: "Canada", team: "individual" }, teamOnly);
  assert.equal(teamVerdict.verdict, "not-eligible");
  assert.ok(teamVerdict.reasons.some((r) => r.key === "elig.teamOnly"));
  const noAges = C.eligibility({ age: 16, country: "Canada" }, { region: "worldwide", fee: 0 });
  assert.equal(noAges.verdict, "check");
  assert.ok(noAges.reasons.some((r) => r.key === "elig.ageUnknown"));
  const named = C.eligibility({ age: 16, country: "Canada" }, { ageMin: 14, ageMax: 18, region: "restricted", regionNote: "Open to Canada only", fee: 0 });
  assert.equal(named.verdict, "not-eligible");
  assert.ok(named.reasons.some((r) => r.key === "elig.regionNames"));
  assert.ok(C.SHARE_KEYS.includes("eligible"));
  const fit = C.fitScore({ age: 16, subjects: ["physics"], maxFee: 0 }, { subjects: ["physics"], ageMin: 14, ageMax: 18, fee: 0, registrationDeadline: "2026-12-20" }, "2026-12-07");
  assert.ok(fit >= 0 && fit <= 100);
});

