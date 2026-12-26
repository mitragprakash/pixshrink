/* ==========================================================================
   PixShrink Core UI Controller
   Theme toggle, Navigation dropdowns, Mobile menu, Toasts, Modals, Dirty guard
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  let isDirty = false;
  let toastContainer = null;

  function t(key, vars, fallback) {
    if (PixShrink.i18n && typeof PixShrink.i18n.t === 'function') {
      return PixShrink.i18n.t(key, vars);
    }
    return fallback != null ? fallback : key;
  }

  function applyTheme(theme) {
    if (PixShrink.theme && typeof PixShrink.theme.applyTheme === 'function') {
      PixShrink.theme.applyTheme(theme);
    }
  }

  function initNavigation() {
    const dropdowns = document.querySelectorAll('.nav-dropdown');

    dropdowns.forEach((dd) => {
      const btn = dd.querySelector('.nav-dropdown-btn');
      if (!btn) return;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const wasOpen = dd.classList.contains('open');
        dropdowns.forEach((other) => other.classList.remove('open'));
        if (!wasOpen) {
          dd.classList.add('open');
          btn.setAttribute('aria-expanded', 'true');
        } else {
          btn.setAttribute('aria-expanded', 'false');
        }
      });
    });

    document.addEventListener('click', () => {
      dropdowns.forEach((dd) => {
        dd.classList.remove('open');
        const btn = dd.querySelector('.nav-dropdown-btn');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        dropdowns.forEach((dd) => dd.classList.remove('open'));
        closeMobileNav();
      }
    });

    const mobileBtn = document.querySelector('[data-mobile-menu-btn]');
    const mobileNav = document.querySelector('[data-mobile-nav]');
    if (mobileBtn && mobileNav) {
      mobileBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = mobileNav.classList.toggle('open');
        mobileBtn.setAttribute('aria-expanded', String(isOpen));
      });

      document.addEventListener('click', (e) => {
        if (mobileNav.classList.contains('open') && !mobileNav.contains(e.target) && !mobileBtn.contains(e.target)) {
          closeMobileNav();
        }
      });

      mobileNav.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', closeMobileNav);
      });
    }
  }

  function closeMobileNav() {
    const mobileNav = document.querySelector('[data-mobile-nav]');
    const mobileBtn = document.querySelector('[data-mobile-menu-btn]');
    if (mobileNav && mobileNav.classList.contains('open')) {
      mobileNav.classList.remove('open');
      if (mobileBtn) mobileBtn.setAttribute('aria-expanded', 'false');
    }
  }

  function ensureToastStack() {
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.className = 'toast-stack';
      toastContainer.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastContainer);
    }
    return toastContainer;
  }

  function showToast(type, title, message, duration = 4000) {
    const stack = ensureToastStack();
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const body = document.createElement('div');
    body.className = 'toast-body';

    const titleEl = document.createElement('div');
    titleEl.className = 'toast-title';
    titleEl.textContent = title;
    body.appendChild(titleEl);

    if (message) {
      const msgEl = document.createElement('div');
      msgEl.className = 'toast-msg';
      msgEl.textContent = message;
      body.appendChild(msgEl);
    }

    const closeBtn = document.createElement('button');
    closeBtn.className = 'toast-close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', t('common.dismissNotification', null, 'Dismiss notification'));
    closeBtn.innerHTML = '✕';
    closeBtn.addEventListener('click', () => toast.remove());

    toast.appendChild(body);
    toast.appendChild(closeBtn);
    stack.appendChild(toast);

    if (duration > 0) {
      setTimeout(() => {
        if (toast.parentNode) toast.remove();
      }, duration);
    }
  }

  const toast = {
    success: (title, msg, ms) => showToast('success', title, msg, ms),
    error: (title, msg, ms = 5500) => showToast('error', title, msg, ms),
    warning: (title, msg, ms = 4800) => showToast('warning', title, msg, ms),
    info: (title, msg, ms) => showToast('info', title, msg, ms)
  };

  function confirmDialog({
    title,
    message,
    confirmText,
    cancelText,
    danger = false
  } = {}) {
    const resolvedTitle = title != null ? title : t('common.confirmAction', null, 'Confirm action');
    const resolvedMessage = message != null ? message : t('common.confirmDefaultMsg', null, 'Are you sure you want to continue?');
    const resolvedConfirm = confirmText != null ? confirmText : t('common.confirm', null, 'Confirm');
    const resolvedCancel = cancelText != null ? cancelText : t('common.cancel', null, 'Cancel');
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';

      const card = document.createElement('div');
      card.className = 'modal-card';
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-modal', 'true');

      const h = document.createElement('h3');
      h.className = 'modal-title';
      h.textContent = resolvedTitle;

      const p = document.createElement('p');
      p.className = 'modal-desc';
      p.textContent = resolvedMessage;

      const actions = document.createElement('div');
      actions.className = 'modal-actions';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-secondary';
      cancelBtn.textContent = resolvedCancel;

      const okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
      okBtn.textContent = resolvedConfirm;

      const cleanup = (result) => {
        backdrop.remove();
        resolve(result);
      };

      cancelBtn.addEventListener('click', () => cleanup(false));
      okBtn.addEventListener('click', () => cleanup(true));
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) cleanup(false);
      });

      actions.appendChild(cancelBtn);
      actions.appendChild(okBtn);
      card.appendChild(h);
      card.appendChild(p);
      card.appendChild(actions);
      backdrop.appendChild(card);
      document.body.appendChild(backdrop);
      okBtn.focus();
    });
  }

  function setDirty(flag) {
    isDirty = Boolean(flag);
  }

  function getDirty() {
    return isDirty;
  }

  // Note: We intentionally do NOT attach a global `beforeunload` handler so users
  // can navigate freely between PixShrink pages and switch languages without
  // unwanted "Leave this page?" browser dialogs. Destructive in-page actions
  // (Clear All, Remove Image, Remove PDF) use explicit confirmation modals instead.

  document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
  });

  PixShrink.ui = {
    toast,
    confirmDialog,
    setDirty,
    isDirty: getDirty,
    applyTheme
  };
})(window);
