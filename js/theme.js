/* ==========================================================================
   PixShrink Cookie-Based Theme Controller
   Manages Light ('light') and Dark ('dark') modes globally via pixShrinkTheme.
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});
  const prefs = PixShrink.preferences;

  const DEFAULT_THEME = prefs ? prefs.DEFAULT_THEME : 'light';
  const listeners = new Set();

  function t(key, fallback) {
    if (PixShrink.i18n && typeof PixShrink.i18n.t === 'function') {
      return PixShrink.i18n.t(key);
    }
    return fallback;
  }

  function readSavedTheme() {
    return prefs ? prefs.getThemePreference() : DEFAULT_THEME;
  }

  let currentTheme = readSavedTheme();

  function updateToggleButtons(theme) {
    if (typeof document === 'undefined') return;
    const isDark = theme === 'dark';
    const label = isDark
      ? t('nav.themeToLight', 'Switch to light mode')
      : t('nav.themeToDark', 'Switch to dark mode');

    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-pressed', String(isDark));
      btn.title = label;
      btn.innerHTML = isDark
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    });
  }

  function applyTheme(theme) {
    const valid = prefs ? prefs.validateTheme(theme) : (theme === 'dark' ? 'dark' : 'light');
    currentTheme = valid;
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-theme', valid);
    }
    updateToggleButtons(valid);
  }

  function setTheme(theme) {
    const valid = prefs ? prefs.setThemePreference(theme) : (theme === 'dark' ? 'dark' : 'light');
    const changed = valid !== currentTheme;
    applyTheme(valid);
    if (changed) {
      listeners.forEach((fn) => {
        try { fn(valid); } catch (_) {}
      });
    }
  }

  function toggleTheme() {
    setTheme(currentTheme === 'dark' ? 'light' : 'dark');
  }

  function getTheme() {
    return currentTheme;
  }

  function subscribe(fn) {
    if (typeof fn === 'function') listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function initializeTheme() {
    const saved = readSavedTheme();
    applyTheme(saved);

    if (typeof document !== 'undefined') {
      document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
        if (btn.dataset.themeBound === '1') return;
        btn.dataset.themeBound = '1';
        btn.addEventListener('click', () => toggleTheme());
      });
    }

    if (PixShrink.i18n && typeof PixShrink.i18n.subscribe === 'function') {
      PixShrink.i18n.subscribe(() => updateToggleButtons(currentTheme));
    }
  }

  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.setAttribute('data-theme', currentTheme);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initializeTheme);
    } else {
      initializeTheme();
    }
  }

  PixShrink.theme = {
    initializeTheme,
    applyTheme,
    setTheme,
    toggleTheme,
    getTheme,
    subscribe
  };
})(window);
