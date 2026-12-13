import fs from "node:fs";
import path from "node:path";

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function trimDesc(s, n) {
  const text = String(s || "").replace(/\s+/g, " ").trim();
  if (text.length <= n) return text;
  return text.slice(0, n - 1).replace(/\s+\S*$/, "") + "\u2026";
}
function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
function fmtFormat(f) {
  if (f === "online") return "Online";
  if (f === "offline") return "In person";
  if (f === "hybrid") return "Hybrid";
  return String(f || "");
}
function feeText(c) {
  if (c.fee === 0) return "Free";
  if (typeof c.fee === "number") return (c.feeCurrency || "") + " " + c.fee;
  return "Not published";
}
function ageText(c) {
  if (c.ageMin != null && c.ageMax != null) return "Ages " + c.ageMin + "\u2013" + c.ageMax;
  if (c.ageMin != null) return "Ages " + c.ageMin + "+";
  if (c.ageMax != null) return "Ages up to " + c.ageMax;
  return "Any age";
}
function fact(label, value) {
  if (!value) return "";
  return '<div class="fact"><div class="fact-label">' + esc(label) + '</div><div class="fact-value">' + esc(value) + "</div></div>";
}
function eventLd(c, canonical) {
  if (!c.eventDate && !(c.deadlineStatus === "confirmed" && c.registrationDeadline)) return null;
  const start = c.eventDate || c.registrationDeadline;
  const obj = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: c.eventDate ? c.name : c.name + " \u2014 registration deadline",
    startDate: start,
    description: c.description || c.name,
    url: canonical,
    eventAttendanceMode: c.format === "online" ? "https://schema.org/OnlineEventAttendanceMode" : c.format === "hybrid" ? "https://schema.org/MixedEventAttendanceMode" : "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled"
  };
  if (c.organiser) obj.organizer = { "@type": "Organization", name: c.organiser };
  if (c.format === "online") obj.location = { "@type": "VirtualLocation", url: c.url || canonical };
  else if (c.country) obj.location = { "@type": "Place", name: c.country };
  if (c.fee === 0) obj.isAccessibleForFree = true;
  if (typeof c.fee === "number" && c.fee > 0) {
    obj.offers = { "@type": "Offer", price: c.fee, priceCurrency: c.feeCurrency || "USD", url: c.url || canonical };
  }
  return obj;
}

export function renderEntry(c, config) {
  const base = String(config.siteUrl || "").replace(/\/?$/, "/");
  const canonical = new URL("c/" + encodeURIComponent(c.id) + "/", base).href;
  const desc = trimDesc(c.description || ("Competition for secondary-school students: " + c.name + "."), 155);
  const ld = eventLd(c, canonical);
  const badge = c.difficulty ? '<span class="badge badge-diff">' + esc(c.difficulty) + "</span>" : "";
  const subjects = (c.subjects || []).map((s) => '<span class="badge badge-subj">' + esc(s.replace(/-/g, " ")) + "</span>").join("");
  const dates = [
    fact("Registration deadline", c.deadlineStatus === "confirmed" ? fmtDate(c.registrationDeadline) : c.deadlineStatus === "expected" ? "Expected " + (c.deadlineWindow || "") : c.deadlineStatus === "rolling" ? "Rolling" : "Dates TBA"),
    fact("Event date", fmtDate(c.eventDate)),
    fact("Results announced", fmtDate(c.resultsDate))
  ].join("");
  const links = [];
  if (c.url) links.push('<a class="d-link" href="' + esc(c.url) + '" rel="noopener">Official website \u2197</a>');
  if (c.sourceUrl) links.push('<a class="d-link" href="' + esc(c.sourceUrl) + '" rel="noopener">Verification source \u2197</a>');
  const ldScript = ld ? '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, "\\u003c") + "</script>" : "";
  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.name)} \u2014 EventCompass</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(c.name)} \u2014 EventCompass">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(c.name)} \u2014 EventCompass">
<meta name="twitter:description" content="${esc(desc)}">
<link rel="icon" href="../../assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../../assets/css/styles.css">
${ldScript}
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="../../"><span class="brand-mark" aria-hidden="true">EC</span><span class="brand-word">EventCompass</span></a>
    <nav class="nav" aria-label="Primary">
      <a href="../../#/calendar">Calendar</a>
      <a href="../../#/stats">Statistics</a>
      <a href="../../#/saved">My list</a>
      <a href="../../#/compare">Compare</a>
    </nav>
  </div>
</header>
<main id="main" class="view">
  <div class="wrap page-body">
    <article class="detail">
      <a class="back-link" href="../../">\u2190 All competitions</a>
      <div class="detail-head">
        <div class="detail-title-wrap">
          <h1 class="detail-title">${esc(c.name)}</h1>
          <p class="detail-org">${esc(c.organiser)}${c.country ? " \u00b7 " + esc(c.country) : ""}</p>
          <div class="detail-badges">${subjects}${badge}</div>
        </div>
      </div>
      <div class="detail-body">
        <div class="detail-main prose">
          <h2 class="detail-section-title">About this competition</h2>
          <p>${esc(c.description)}</p>
          <h2 class="detail-section-title">Eligibility</h2>
          <p>${esc(ageText(c))} \u00b7 ${esc(c.team === "team" ? "Team" : "Individual")}${c.regionNote ? " \u00b7 " + esc(c.regionNote) : ""}</p>
          <h2 class="detail-section-title">Format &amp; rounds</h2>
          <p>${esc(fmtFormat(c.format))} \u00b7 ${esc(c.rounds || "See official website")}</p>
          ${c.syllabus ? "<p><strong>Topics &amp; syllabus:</strong> " + esc(c.syllabus) + "</p>" : ""}
          <h2 class="detail-section-title">Prizes &amp; recognition</h2>
          <p>${esc(c.prizes || "See official website")}</p>
          <h2 class="detail-section-title">Key dates</h2>
          <dl class="d-facts">${dates}</dl>
          <p class="verified-note">Verified ${esc(fmtDate(c.verified))}. Always confirm on the official website before registering.</p>
          <p><a class="btn" href="../../#/c/${encodeURIComponent(c.id)}">Open in the competition browser</a></p>
        </div>
        <aside class="facts-card">
          ${fact("Organiser", c.organiser)}
          ${fact("Based in", c.country)}
          ${fact("Entry", c.team === "team" ? "Team" : "Individual")}
          ${fact("Format", fmtFormat(c.format))}
          ${fact("Region", c.region === "worldwide" ? "Worldwide" : "Region-restricted")}
          ${fact("Registration fee", feeText(c))}
          ${fact("Typical preparation", c.prepHours != null ? c.prepHours + " hours" : "")}
          <div class="d-links">${links.join("")}</div>
        </aside>
      </div>
    </article>
  </div>
</main>
<footer class="site-footer"><div class="wrap footer-inner"><div class="footer-brand"><span class="brand-mark brand-mark-sm" aria-hidden="true">EC</span><div><p class="footer-title">EventCompass</p><p class="footer-note">Independent directory. Always confirm details on the official website before registering.</p></div></div></div></footer>
</body>
</html>`;
}

export function writeEntryPages(entries, outDir, config) {
  let count = 0;
  for (const c of entries) {
    const dir = path.join(outDir, "c", c.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), renderEntry(c, config));
    count++;
  }
  return count;
}
