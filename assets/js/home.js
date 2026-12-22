/* EventCompass home page: school and age picker, and the updates panel. */
(function () {
  "use strict";

  var HUB = window.HUB;
  var form = document.getElementById("choose-form");
  var schoolInput = document.getElementById("f-school");
  var ageSelect = document.getElementById("f-age");
  var error = document.getElementById("choose-error");

  // Ages 11 to 19, the same range the competitions app uses.
  var options = "";
  for (var age = 11; age <= 19; age++) {
    options += '<option value="' + age + '">' + age + "</option>";
  }
  ageSelect.insertAdjacentHTML("beforeend", options);

  var saved = HUB.read("hub.profile", null);
  if (saved) {
    schoolInput.value = saved.school || "";
    if (saved.age) ageSelect.value = String(saved.age);
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var school = schoolInput.value.trim();
    var years = parseInt(ageSelect.value, 10);
    if (!school || !years) {
      error.hidden = false;
      (school ? ageSelect : schoolInput).focus();
      return;
    }
    error.hidden = true;
    HUB.write("hub.profile", { school: school, age: years });
    window.location.href = "categories.html";
  });

  var list = document.getElementById("updates-list");
  var updates = (window.HUB_DATA && window.HUB_DATA.updates) || [];
  if (!updates.length) {
    list.innerHTML = '<p class="hub-note">No updates yet.</p>';
    return;
  }
  list.innerHTML = updates.map(function (u) {
    var points = (u.points || []).map(function (p) {
      return "<li>" + HUB.esc(p) + "</li>";
    }).join("");
    return '<article class="update-item">' +
      '<p class="update-meta"><span class="update-date">' + HUB.esc(HUB.fmtDate(u.date)) + "</span>" +
      (u.version ? ' <span class="update-ver">v' + HUB.esc(u.version) + "</span>" : "") + "</p>" +
      '<h3 class="update-title">' + HUB.esc(u.title) + "</h3>" +
      '<ul class="update-points">' + points + "</ul>" +
      "</article>";
  }).join("");
})();
