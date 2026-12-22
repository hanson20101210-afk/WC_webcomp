/* EventCompass home and explore content. Edit this file by hand.
   Plain JavaScript on purpose, so it also works when opened from disk (file://).

   updates:       shown on the home page, newest first.
                  { date: "YYYY-MM-DD", version: "x.y.z", title: "...", points: ["...", "..."] }

   events, news, announcements: items shown on the explore page.
                  { id: "unique-id", title: "...", date: "YYYY-MM-DD" or null,
                    summary: "one line", meta: "optional short label",
                    tags: ["optional", "search words"],
                    url: "where the item's own page is, e.g. events/#/e/unique-id" }
                  date null means "date to be confirmed" and counts as upcoming.
                  A date in the past means the item is not upcoming (it still
                  appears under Pinned if the user pins it).

   Competitions are read automatically from data/competitions.data.js. */
window.HUB_DATA = {
  updates: [
    {
      date: "2026-12-13",
      version: "0.2.2",
      title: "Restore and rebrand",
      points: [
        "Site renamed to EventCompass, with the new EC monogram.",
        "Added the Canadian Astronomy and Astrophysics Olympiad and the Harvard-MIT Chemistry Olympiad.",
        "Fixed dropdown text that was hard to read in Firefox light mode."
      ]
    },
    {
      date: "2026-12-10",
      version: "0.2.1",
      title: "Compact publishing",
      points: [
        "The publish build is now 29 files, under the GitHub drag-and-drop limit.",
        "Static per-entry pages are optional."
      ]
    }
  ],
  events: [],
  news: [],
  announcements: []
};
