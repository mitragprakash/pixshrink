/* ==========================================================================
   PixShrink Cookie-Based Preference Manager
   Single source of truth for global language & theme preferences using cookies.
   - pixShrinkLanguage: 'en' | 'ta' (default: 'en')
   - pixShrinkTheme: 'light' | 'dark' (default: 'light')
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  const LANGUAGE_COOKIE = 'pixShrinkLanguage';
  const THEME_COOKIE = 'pixShrinkTheme';
  const COOKIE_MAX_AGE = 31536000; // 365 days

  const SUPPORTED_LANGUAGES = ['en', 'ta'];
  const DEFAULT_LANGUAGE = 'en';

  const SUPPORTED_THEMES = ['light', 'dark'];
  const DEFAULT_THEME = 'light';

  function setPreferenceCookie(name, value) {
    if (typeof document === 'undefined') return;
    const isHttps = global.location && global.location.protocol === 'https:';
    document.cookie =
      `${name}=${encodeURIComponent(value)}; max-age=${COOKIE_MAX_AGE}; path=/; SameSite=Lax` +
      (isHttps ? '; Secure' : '');
  }

  function getPreferenceCookie(name) {
    if (typeof document === 'undefined' || !document.cookie) return null;
    const prefix = `${name}=`;
    const cookie = document.cookie
      .split('; ')
      .find((item) => item.startsWith(prefix));
    return cookie ? decodeURIComponent(cookie.substring(prefix.length)) : null;
  }

  function validateLanguage(value) {
    const clean = String(value || '').trim().toLowerCase();
    return SUPPORTED_LANGUAGES.includes(clean) ? clean : DEFAULT_LANGUAGE;
  }

  function validateTheme(value) {
    const clean = String(value || '').trim().toLowerCase();
    return SUPPORTED_THEMES.includes(clean) ? clean : DEFAULT_THEME;
  }

  function getLanguagePreference() {
    return validateLanguage(getPreferenceCookie(LANGUAGE_COOKIE));
  }

  function setLanguagePreference(lang) {
    const valid = validateLanguage(lang);
    setPreferenceCookie(LANGUAGE_COOKIE, valid);
    return valid;
  }

  function getThemePreference() {
    return validateTheme(getPreferenceCookie(THEME_COOKIE));
  }

  function setThemePreference(theme) {
    const valid = validateTheme(theme);
    setPreferenceCookie(THEME_COOKIE, valid);
    return valid;
  }

  PixShrink.preferences = {
    LANGUAGE_COOKIE,
    THEME_COOKIE,
    SUPPORTED_LANGUAGES,
    DEFAULT_LANGUAGE,
    SUPPORTED_THEMES,
    DEFAULT_THEME,
    setPreferenceCookie,
    getPreferenceCookie,
    validateLanguage,
    validateTheme,
    getLanguagePreference,
    setLanguagePreference,
    getThemePreference,
    setThemePreference
  };
})(window);
