/* ==========================================================================
   PixShrink Cookie-Based Language Controller
   Manages English ('en') and Tamil ('ta') switching, DOM translation, and
   dynamic component notifications.
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});
  const prefs = PixShrink.preferences;

  const SUPPORTED = prefs ? prefs.SUPPORTED_LANGUAGES : ['en', 'ta'];
  const DEFAULT_LANG = prefs ? prefs.DEFAULT_LANGUAGE : 'en';
  const listeners = new Set();

  function getTranslations() {
    return PixShrink.translationDictionary || { en: {}, ta: {} };
  }

  function normalizeLang(lang) {
    if (prefs) return prefs.validateLanguage(lang);
    const clean = String(lang || '').trim().toLowerCase();
    return SUPPORTED.includes(clean) ? clean : DEFAULT_LANG;
  }

  function readSavedLang() {
    return prefs ? prefs.getLanguagePreference() : DEFAULT_LANG;
  }

  let currentLang = readSavedLang();

  function t(key, vars) {
    const translations = getTranslations();
    const dict = translations[currentLang] || translations[DEFAULT_LANG] || {};
    const enDict = translations.en || {};
    let str = Object.prototype.hasOwnProperty.call(dict, key)
      ? dict[key]
      : Object.prototype.hasOwnProperty.call(enDict, key)
        ? enDict[key]
        : key;
    if (vars && typeof vars === 'object') {
      str = String(str).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : ''));
    }
    return str;
  }

  function updateSwitcherUI() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-lang-switcher]').forEach((group) => {
      group.setAttribute('aria-label', t('nav.langAria'));
      group.querySelectorAll('[data-lang]').forEach((btn) => {
        const active = btn.getAttribute('data-lang') === currentLang;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    });
  }

  function applyTranslations(rootOrLang) {
    if (typeof document === 'undefined') return;
    let scope = document;
    if (typeof rootOrLang === 'string') {
      currentLang = normalizeLang(rootOrLang);
    } else if (rootOrLang && typeof rootOrLang.querySelectorAll === 'function') {
      scope = rootOrLang;
    }
    if (!scope) return;

    document.documentElement.lang = currentLang;

    const titleEl = document.querySelector('title[data-i18n]');
    if (titleEl) {
      const val = t(titleEl.getAttribute('data-i18n'));
      if (val) document.title = val;
    }

    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      if (el.tagName === 'TITLE') return;
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });

    scope.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const key = el.getAttribute('data-i18n-html');
      if (key) el.innerHTML = t(key);
    });

    scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });

    scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', t(key));
    });

    scope.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria-label');
      if (key) el.setAttribute('aria-label', t(key));
    });

    scope.querySelectorAll('[data-i18n-alt]').forEach((el) => {
      const key = el.getAttribute('data-i18n-alt');
      if (key) el.setAttribute('alt', t(key));
    });

    updateSwitcherUI();
    if (document.documentElement) {
      document.documentElement.classList.remove('i18n-loading');
    }
  }

  function setLang(lang) {
    const next = prefs ? prefs.setLanguagePreference(lang) : normalizeLang(lang);
    const changed = next !== currentLang;
    currentLang = next;

    applyTranslations(document);

    if (changed) {
      listeners.forEach((fn) => {
        try { fn(currentLang); } catch (_) {}
      });
      try {
        global.dispatchEvent(new global.CustomEvent('pixshrink-lang-changed', { detail: { lang: currentLang } }));
      } catch (_) {}
    }
  }

  function getLang() {
    return currentLang;
  }

  function subscribe(fn) {
    if (typeof fn === 'function') listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function initSwitchers() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-lang-switcher]').forEach((group) => {
      if (group.dataset.i18nBound === '1') return;
      group.dataset.i18nBound = '1';
      group.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-lang]');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        const target = btn.getAttribute('data-lang');
        if (target) setLang(target);
      });
    });
    updateSwitcherUI();
    if (document.documentElement) {
      document.documentElement.classList.remove('i18n-loading');
    }
  }

  function initializeLanguage() {
    currentLang = readSavedLang();
    initSwitchers();
    applyTranslations(currentLang);
  }

  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = currentLang;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initializeLanguage);
    } else {
      initializeLanguage();
    }
  }

  const api = {
    LANG_KEY: prefs ? prefs.LANGUAGE_COOKIE : 'pixShrinkLanguage',
    SUPPORTED,
    get translations() {
      return getTranslations();
    },
    getLang,
    setLang,
    changeLanguage: setLang,
    initializeLanguage,
    t,
    applyTranslations,
    initSwitchers,
    subscribe
  };

  PixShrink.language = api;
  PixShrink.i18n = api;
})(window);
