/* EventCompass — i18n core.
   Language packs register themselves with WC.register(code, dict). */
(function () {
  "use strict";
  var langs = [
    { code: "en",      label: "English",        locale: "en-GB" },
    { code: "zh-Hans", label: "简体中文",        locale: "zh-CN" },
    { code: "zh-Hant", label: "繁體中文",        locale: "zh-TW" },
    { code: "ms",      label: "Bahasa Melayu",  locale: "ms-MY" },
    { code: "es",      label: "Español",        locale: "es-ES" },
    { code: "fr",      label: "Français",       locale: "fr-FR" },
    { code: "ja",      label: "日本語",          locale: "ja-JP" },
    { code: "hi",      label: "हिन्दी",           locale: "hi-IN" },
    { code: "ko",      label: "한국어",          locale: "ko-KR" },
    { code: "de",      label: "Deutsch",        locale: "de-DE" },
    { code: "ru",      label: "Русский",        locale: "ru-RU" }
  ];
  var dicts = {};
  window.WC = {
    langs: langs,
    dicts: dicts,
    register: function (code, dict) {
      dicts[code] = Object.assign(dicts[code] || {}, dict);
    },
    t: function (lang, key, vars) {
      var d = dicts[lang] || {};
      var s = d[key];
      if (s == null) s = (dicts.en || {})[key];
      if (s == null) s = key;
      if (vars) {
        s = s.replace(/\{(\w+)\}/g, function (m, k) {
          return vars[k] != null ? String(vars[k]) : m;
        });
      }
      return s;
    },
    locale: function (lang) {
      for (var i = 0; i < langs.length; i++) if (langs[i].code === lang) return langs[i].locale;
      return "en-GB";
    },
    isRTL: function () { return false; }
  };
})();