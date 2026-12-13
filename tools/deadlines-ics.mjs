import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const core = require("../assets/js/core.js");

export function deadlineCalendar(entries, options) {
  const opts = options || {};
  const today = opts.today || core.todayISO();
  const list = entries
    .filter((c) => c && c.deadlineStatus === "confirmed" && c.registrationDeadline)
    .filter((c) => c.registrationDeadline >= today)
    .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline) || a.id.localeCompare(b.id));
  const events = list.map((c) => {
    const bits = [];
    if (c.organiser) bits.push("Organiser: " + c.organiser);
    if (c.fee === 0) bits.push("Fee: Free");
    else if (typeof c.fee === "number") bits.push("Fee: " + (c.feeCurrency || "") + " " + c.fee);
    const ages = c.ageMin != null && c.ageMax != null ? "Ages " + c.ageMin + "-" + c.ageMax : c.ageMin != null ? "Ages " + c.ageMin + "+" : c.ageMax != null ? "Ages up to " + c.ageMax : "";
    if (ages) bits.push("Eligibility: " + ages + (c.region === "restricted" && c.regionNote ? " (" + c.regionNote + ")" : ""));
    if (c.url) bits.push(c.url);
    return {
      uid: c.id + "@wcwebcomp",
      date: c.registrationDeadline,
      stamp: c.verified,
      summary: c.name + " \u2014 registration deadline",
      description: bits.join("\n"),
      url: c.url
    };
  });
  return { text: core.buildICS(events, { name: "EventCompass deadlines" }), count: events.length };
}
