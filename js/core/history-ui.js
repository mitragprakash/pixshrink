/* ==========================================================================
   PixShrink Recent Activity / History UI
   Renders the Recent Activity dashboard on the homepage using the
   [data-history-dashboard] markup contract:
     [data-history-search]   filename search input
     [data-history-filters]  filter chip container (chips built by this file)
     [data-history-sort]     optional newest/oldest <select>
     [data-history-list]     activity list mount
     [data-history-empty]    true empty state (no records at all)
     [data-history-noresults] filtered-empty state
     [data-history-count]    "N activities" label
     [data-history-clear-btn] clear-history buttons
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  function t(key, vars, fallback) {
    if (PixShrink.i18n && typeof PixShrink.i18n.t === 'function') {
      return PixShrink.i18n.t(key, vars);
    }
    return fallback != null ? fallback : key;
  }

  function toolLabel(rec) {
    if (rec && rec.toolId) {
      const key = `hist.tool.${rec.toolId}`;
      const translated = t(key, null, null);
      if (translated && translated !== key) return translated;
    }
    return (rec && rec.tool) || t('hist.tool.default', null, 'PixShrink Tool');
  }

  const FILTERS = [
    { id: 'all', label: 'All Activities' },
    { id: 'photos', label: 'Photos' },
    { id: 'pdfs', label: 'PDFs' },
    { id: 'compression', label: 'Compression' },
    { id: 'editing', label: 'Editing' },
    { id: 'cropping', label: 'Cropping' },
    { id: 'resizing', label: 'Resizing' },
    { id: 'conversion', label: 'Conversion' }
  ];

  const STATUS_LABELS = { completed: 'Completed', processing: 'Processing', failed: 'Failed' };

  const ICON_PHOTO =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>';
  const ICON_PDF =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>';
  const ICON_DOWNLOAD =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  const ICON_EYE =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const ICON_RENAME =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
  const ICON_TRASH =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';
  const ICON_OPEN =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';

  /* ------------------------------ Pure helpers ------------------------------ */

  function formatDateTime(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso || '');
    const lang = PixShrink.i18n && typeof PixShrink.i18n.getLang === 'function' ? PixShrink.i18n.getLang() : 'en';
    const locale = lang === 'ta' ? 'ta-IN' : undefined;
    return d.toLocaleString(locale, {
      month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'
    });
  }

  function formatDims(dims) {
    return dims ? `${dims.w} × ${dims.h}` : '';
  }

  function savingsText(originalSize, finalSize) {
    if (!originalSize || originalSize <= 0 || finalSize == null) return '';
    const pct = ((originalSize - finalSize) / originalSize) * 100;
    if (pct >= 0) return `-${pct.toFixed(pct >= 10 ? 0 : 1)}%`;
    return `+${Math.abs(pct).toFixed(1)}%`;
  }

  function matchesFilter(rec, filter) {
    if (!filter || filter === 'all') return true;
    if (filter === 'photos') return rec.kind === 'photo';
    if (filter === 'pdfs') return rec.kind === 'pdf';
    return Array.isArray(rec.categories) && rec.categories.includes(filter);
  }

  function filterActivities(records, options) {
    const opts = options || {};
    const filter = opts.filter || 'all';
    const query = String(opts.query || '').trim().toLowerCase();
    const sort = opts.sort === 'old' ? 'old' : 'new';

    const out = (records || []).filter((rec) => {
      if (!matchesFilter(rec, filter)) return false;
      if (!query) return true;
      const haystack = [rec.label, rec.fileName, rec.originalName, rec.tool]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });

    out.sort((a, b) => {
      const diff = new Date(a.timestamp) - new Date(b.timestamp);
      return sort === 'old' ? diff : -diff;
    });
    return out;
  }

  /* ------------------------------- Modal helpers ------------------------------- */

  function closeModal(backdrop) {
    if (backdrop && backdrop.parentNode) backdrop.remove();
  }

  function modalShell(titleText) {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';

    const card = document.createElement('div');
    card.className = 'modal-card history-modal-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');

    const h = document.createElement('h3');
    h.className = 'modal-title';
    h.textContent = titleText;
    card.appendChild(h);

    backdrop.appendChild(card);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
    backdrop.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal(backdrop);
    });
    document.body.appendChild(backdrop);
    return { backdrop, card };
  }

  /* --------------------------------- Dashboard --------------------------------- */

  function initDashboard(root) {
    if (!root || root.dataset.historyReady === '1') return;
    root.dataset.historyReady = '1';

    const history = PixShrink.history;
    const utils = PixShrink.utils || {};
    const ui = PixShrink.ui || {};
    const formatBytes = utils.formatBytes || ((n) => `${n || 0} B`);

    const limit = parseInt(root.dataset.historyLimit || '0', 10) || 0; // 0 = unlimited
    const listEl = root.querySelector('[data-history-list]');
    const emptyEl = root.querySelector('[data-history-empty]');
    const noResultsEl = root.querySelector('[data-history-noresults]');
    const toolbarEl = root.querySelector('[data-history-toolbar]');
    const countEl = root.querySelector('[data-history-count]');
    const searchEl = root.querySelector('[data-history-search]');
    const filtersEl = root.querySelector('[data-history-filters]');
    const sortEl = root.querySelector('[data-history-sort]');
    const clearBtns = root.querySelectorAll('[data-history-clear-btn]');

    if (!history || !listEl) return;

    const state = {
      filter: 'all',
      query: '',
      sort: sortEl && sortEl.value === 'old' ? 'old' : 'new'
    };

    // Filter chips
    function renderFilters() {
      if (!filtersEl) return;
      filtersEl.innerHTML = '';
      FILTERS.forEach((f) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `chip${f.id === state.filter ? ' active' : ''}`;
        chip.dataset.filter = f.id;
        chip.setAttribute('aria-pressed', String(f.id === state.filter));
        chip.textContent = t(`hist.filter.${f.id}`, null, f.label);
        filtersEl.appendChild(chip);
      });
    }

    if (filtersEl) {
      renderFilters();
      filtersEl.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-filter]');
        if (!chip) return;
        state.filter = chip.dataset.filter;
        filtersEl.querySelectorAll('.chip').forEach((c) => {
          const active = c === chip;
          c.classList.toggle('active', active);
          c.setAttribute('aria-pressed', String(active));
        });
        render();
      });
    }

    if (searchEl) {
      const onSearch = () => {
        state.query = searchEl.value;
        render();
      };
      searchEl.addEventListener('input', onSearch);
    }

    if (sortEl) {
      sortEl.addEventListener('change', () => {
        state.sort = sortEl.value === 'old' ? 'old' : 'new';
        render();
      });
    }

    const resetFiltersBtn = root.querySelector('[data-history-reset-filters]');
    if (resetFiltersBtn) {
      resetFiltersBtn.addEventListener('click', () => {
        state.filter = 'all';
        state.query = '';
        if (searchEl) searchEl.value = '';
        if (filtersEl) {
          filtersEl.querySelectorAll('.chip').forEach((c) => {
            const active = c.dataset.filter === 'all';
            c.classList.toggle('active', active);
            c.setAttribute('aria-pressed', String(active));
          });
        }
        render();
      });
    }

    clearBtns.forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!history.list().length) return;
        let ok = true;
        if (ui.confirmDialog) {
          ok = await ui.confirmDialog({
            title: t('hist.clearConfirmTitle', null, 'Clear all history?'),
            message: t(
              'hist.clearConfirmMsg',
              null,
              'This permanently removes every activity record and any processed files saved on this device. Files you already downloaded are not affected.'
            ),
            confirmText: t('hist.clearBtn', null, 'Clear History'),
            cancelText: t('common.cancel', null, 'Cancel'),
            danger: true
          });
        }
        if (!ok) return;
        history.clearAll();
        if (ui.toast) {
          ui.toast.info(
            t('hist.clearedTitle', null, 'History cleared'),
            t('hist.clearedMsg', null, 'All activity records were removed from this device.')
          );
        }
        render();
      });
    });

    /* ------------------------------ Item rendering ------------------------------ */

    function statusBadge(rec) {
      const badge = document.createElement('span');
      badge.className = `badge history-status history-status-${rec.status}`;
      const dot = document.createElement('span');
      dot.className = 'history-status-dot';
      dot.setAttribute('aria-hidden', 'true');
      badge.appendChild(dot);
      badge.appendChild(
        document.createTextNode(t(`hist.status.${rec.status}`, null, STATUS_LABELS[rec.status] || 'Completed'))
      );
      return badge;
    }

    function actionButton(action, label, className, iconSvg, ariaLabel) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn btn-sm ${className}`;
      btn.dataset.action = action;
      btn.setAttribute('aria-label', ariaLabel || label);
      btn.title = label;
      if (iconSvg) btn.innerHTML = iconSvg;
      const txt = document.createElement('span');
      txt.className = 'history-action-label';
      txt.textContent = label;
      btn.appendChild(txt);
      return btn;
    }

    function buildItem(rec) {
      const item = document.createElement('article');
      item.className = 'history-item';
      item.dataset.id = rec.id;

      const icon = document.createElement('div');
      icon.className = `history-icon ${rec.kind === 'pdf' ? 'history-icon-pdf' : 'history-icon-photo'}`;
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = rec.kind === 'pdf' ? ICON_PDF : ICON_PHOTO;
      item.appendChild(icon);

      const body = document.createElement('div');
      body.className = 'history-body';

      const topRow = document.createElement('div');
      topRow.className = 'history-top-row';
      const name = document.createElement('h3');
      name.className = 'history-name';
      name.textContent = rec.label || rec.fileName;
      name.title = rec.label || rec.fileName;
      topRow.appendChild(name);
      topRow.appendChild(statusBadge(rec));
      body.appendChild(topRow);

      const meta = document.createElement('div');
      meta.className = 'history-meta';
      const formatPart =
        rec.outputFormat ||
        rec.originalFormat ||
        (rec.kind === 'pdf' ? 'PDF' : t('hist.kind.image', null, 'Image'));
      const tName = toolLabel(rec);
      meta.textContent = `${tName} • ${formatPart} • ${formatDateTime(rec.timestamp)}`;
      body.appendChild(meta);

      if (rec.details) {
        const details = document.createElement('p');
        details.className = 'history-details';
        details.textContent = rec.details;
        body.appendChild(details);
      }

      const stats = document.createElement('div');
      stats.className = 'history-stats mono';
      const statParts = [];
      if (rec.originalSize != null && rec.finalSize != null) {
        const saved = savingsText(rec.originalSize, rec.finalSize);
        statParts.push(
          `${formatBytes(rec.originalSize)} → ${formatBytes(rec.finalSize)}${saved ? ` (${saved})` : ''}`
        );
      } else if (rec.finalSize != null) {
        statParts.push(t('hist.finalSize', { size: formatBytes(rec.finalSize) }, `Final size: ${formatBytes(rec.finalSize)}`));
      } else if (rec.originalSize != null) {
        statParts.push(t('hist.originalSize', { size: formatBytes(rec.originalSize) }, `Original size: ${formatBytes(rec.originalSize)}`));
      }
      if (rec.originalDims && rec.finalDims) {
        const same =
          rec.originalDims.w === rec.finalDims.w && rec.originalDims.h === rec.finalDims.h;
        statParts.push(
          same
            ? `${formatDims(rec.finalDims)} px`
            : `${formatDims(rec.originalDims)} → ${formatDims(rec.finalDims)} px`
        );
      } else if (rec.finalDims) {
        statParts.push(`${formatDims(rec.finalDims)} px`);
      }
      if (rec.pageCount != null) {
        statParts.push(
          rec.pageCount === 1
            ? t('hist.pagesOne', { n: rec.pageCount }, `${rec.pageCount} page`)
            : t('hist.pagesMany', { n: rec.pageCount }, `${rec.pageCount} pages`)
        );
      }
      if (statParts.length) {
        stats.textContent = statParts.join('  •  ');
        body.appendChild(stats);
      }

      if (rec.status === 'completed') {
        const avail = document.createElement('div');
        avail.className = `history-availability ${rec.hasFile ? 'is-available' : 'is-missing'}`;
        avail.textContent = rec.hasFile
          ? t('hist.fileSaved', null, 'Processed file saved on this device')
          : t('hist.fileMissing', null, 'Processed file is no longer available on this device');
        body.appendChild(avail);
      }

      item.appendChild(body);

      const actions = document.createElement('div');
      actions.className = 'history-actions';

      const viewBtn = actionButton('view', t('hist.act.details', null, 'Details'), 'btn-secondary', ICON_EYE);
      const dlBtn = actionButton('download', t('hist.act.download', null, 'Download'), 'btn-primary', ICON_DOWNLOAD);
      const downloadable = rec.status === 'completed' && rec.hasFile;
      dlBtn.disabled = !downloadable;
      dlBtn.title = downloadable
        ? t('hist.act.dlTitle', null, 'Download processed file')
        : t('hist.act.dlUnavailable', null, 'Processed file is no longer available');
      const renameBtn = actionButton('rename', t('hist.act.rename', null, 'Rename'), 'btn-ghost', ICON_RENAME);
      const removeBtn = actionButton('remove', t('hist.act.remove', null, 'Remove'), 'btn-danger', ICON_TRASH);

      const openLink = document.createElement('a');
      openLink.className = 'btn btn-ghost btn-sm';
      openLink.href = history.resolveToolHref(rec.toolId);
      openLink.setAttribute('aria-label', t('hist.act.openToolAria', { tool: tName }, `Open ${tName} again`));
      openLink.title = t('hist.act.openToolAgain', null, 'Open Tool Again');
      openLink.innerHTML = ICON_OPEN;
      const openTxt = document.createElement('span');
      openTxt.className = 'history-action-label';
      openTxt.textContent = t('hist.act.openTool', null, 'Open Tool');
      openLink.appendChild(openTxt);

      actions.appendChild(viewBtn);
      actions.appendChild(dlBtn);
      actions.appendChild(renameBtn);
      actions.appendChild(openLink);
      actions.appendChild(removeBtn);
      item.appendChild(actions);

      return item;
    }

    /* --------------------------------- Actions --------------------------------- */

    async function downloadRecord(rec) {
      if (!rec || rec.status !== 'completed') return;
      const blob = await history.getFileBlob(rec.id);
      if (!blob) {
        if (ui.toast) {
          ui.toast.warning(
            t('hist.missingTitle', null, 'File no longer available'),
            t(
              'hist.missingMsg',
              null,
              'This processed file is no longer stored on this device, but its history record is kept.'
            )
          );
        }
        render();
        return;
      }
      if (utils.downloadBlob) utils.downloadBlob(blob, rec.fileName);
      if (ui.toast) ui.toast.success(t('hist.dlStarted', null, 'Download started'), rec.fileName);
    }

    function openRename(rec) {
      const { backdrop, card } = modalShell(t('hist.renameTitle', null, 'Rename activity'));

      const desc = document.createElement('p');
      desc.className = 'modal-desc';
      desc.textContent = t(
        'hist.renameDesc',
        null,
        'Give this activity a clearer name. The processed file name stays unchanged.'
      );
      card.appendChild(desc);

      const group = document.createElement('div');
      group.className = 'control-group';
      const label = document.createElement('label');
      label.className = 'control-label';
      label.htmlFor = 'historyRenameInput';
      label.textContent = t('hist.renameLabel', null, 'Activity name');
      const input = document.createElement('input');
      input.type = 'text';
      input.id = 'historyRenameInput';
      input.className = 'input';
      input.value = rec.label || rec.fileName;
      input.maxLength = 220;
      group.appendChild(label);
      group.appendChild(input);
      card.appendChild(group);

      const actions = document.createElement('div');
      actions.className = 'modal-actions';
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-secondary';
      cancelBtn.textContent = t('common.cancel', null, 'Cancel');
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn btn-primary';
      saveBtn.textContent = t('hist.renameSave', null, 'Save Name');
      actions.appendChild(cancelBtn);
      actions.appendChild(saveBtn);
      card.appendChild(actions);

      function save() {
        const value = input.value.trim();
        if (!value) {
          if (ui.toast) {
            ui.toast.warning(
              t('hist.renameEmptyTitle', null, 'Name is empty'),
              t('hist.renameEmptyMsg', null, 'Enter a name for this activity.')
            );
          }
          input.focus();
          return;
        }
        history.rename(rec.id, value);
        closeModal(backdrop);
        if (ui.toast) ui.toast.success(t('hist.renamedTitle', null, 'Activity renamed'), value);
        render();
      }

      cancelBtn.addEventListener('click', () => closeModal(backdrop));
      saveBtn.addEventListener('click', save);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') save();
      });
      input.focus();
      input.select();
    }

    function openDetails(rec) {
      const { backdrop, card } = modalShell(t('hist.detailsTitle', null, 'Activity details'));

      const rows = [];
      rows.push([t('hist.d.activityName', null, 'Activity name'), rec.label || rec.fileName]);
      if (rec.fileName && rec.fileName !== rec.label) rows.push([t('hist.d.outputFile', null, 'Output file'), rec.fileName]);
      if (rec.originalName) rows.push([t('hist.d.originalFile', null, 'Original file'), rec.originalName]);
      rows.push([t('hist.d.toolUsed', null, 'Tool used'), toolLabel(rec)]);
      const fmt = rec.originalFormat || rec.outputFormat
        ? `${rec.originalFormat || '—'} → ${rec.outputFormat || '—'}`
        : rec.kind === 'pdf' ? 'PDF' : t('hist.kind.image', null, 'Image');
      rows.push([t('hist.d.fileType', null, 'File type / format'), fmt]);
      rows.push([t('hist.d.status', null, 'Status'), t(`hist.status.${rec.status}`, null, STATUS_LABELS[rec.status] || rec.status)]);
      rows.push([t('hist.d.dateTime', null, 'Date & time'), formatDateTime(rec.timestamp)]);
      if (rec.originalSize != null) rows.push([t('hist.d.origSize', null, 'Original size'), formatBytes(rec.originalSize)]);
      if (rec.finalSize != null) rows.push([t('hist.d.finalSize', null, 'Final size'), formatBytes(rec.finalSize)]);
      if (rec.originalSize != null && rec.finalSize != null) {
        const saved = savingsText(rec.originalSize, rec.finalSize);
        if (saved) rows.push([t('hist.d.sizeChange', null, 'Size change'), saved]);
      }
      if (rec.originalDims) rows.push([t('hist.d.origDims', null, 'Original dimensions'), `${formatDims(rec.originalDims)} px`]);
      if (rec.finalDims) rows.push([t('hist.d.finalDims', null, 'Final dimensions'), `${formatDims(rec.finalDims)} px`]);
      if (rec.pageCount != null) rows.push([t('hist.d.pages', null, 'Pages'), String(rec.pageCount)]);
      if (rec.details) rows.push([t('hist.d.details', null, 'Operation details'), rec.details]);
      rows.push([
        t('hist.d.availability', null, 'File availability'),
        rec.status !== 'completed'
          ? t('hist.avail.notAvailable', null, 'Not available')
          : rec.hasFile
            ? t('hist.avail.saved', null, 'Saved on this device — you can download it again')
            : t('hist.avail.missing', null, 'No longer available on this device (record only)')
      ]);

      const dl = document.createElement('dl');
      dl.className = 'history-detail-list';
      rows.forEach(([term, value]) => {
        const wrap = document.createElement('div');
        wrap.className = 'history-detail-row';
        const dt = document.createElement('dt');
        dt.textContent = term;
        const dd = document.createElement('dd');
        dd.textContent = value;
        wrap.appendChild(dt);
        wrap.appendChild(dd);
        dl.appendChild(wrap);
      });
      card.appendChild(dl);

      const actions = document.createElement('div');
      actions.className = 'modal-actions history-modal-actions';

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'btn btn-secondary';
      closeBtn.textContent = t('common.close', null, 'Close');

      const openLink = document.createElement('a');
      openLink.className = 'btn btn-secondary';
      openLink.href = history.resolveToolHref(rec.toolId);
      openLink.textContent = t('hist.act.openToolAgain', null, 'Open Tool Again');

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'btn btn-soft';
      renameBtn.textContent = t('hist.act.rename', null, 'Rename');

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'btn btn-primary';
      dlBtn.textContent = t('hist.dlFileBtn', null, 'Download File');
      const downloadable = rec.status === 'completed' && rec.hasFile;
      dlBtn.disabled = !downloadable;
      dlBtn.title = downloadable
        ? t('hist.act.dlTitle', null, 'Download processed file')
        : t('hist.act.dlUnavailable', null, 'Processed file is no longer available');

      actions.appendChild(closeBtn);
      actions.appendChild(openLink);
      actions.appendChild(renameBtn);
      actions.appendChild(dlBtn);
      card.appendChild(actions);

      closeBtn.addEventListener('click', () => closeModal(backdrop));
      renameBtn.addEventListener('click', () => {
        closeModal(backdrop);
        openRename(rec);
      });
      dlBtn.addEventListener('click', async () => {
        await downloadRecord(rec);
        closeModal(backdrop);
      });
      closeBtn.focus();
    }

    listEl.addEventListener('click', (e) => {
      const actionEl = e.target.closest('[data-action]');
      if (!actionEl || actionEl.disabled) return;
      const itemEl = e.target.closest('.history-item');
      if (!itemEl) return;
      const rec = history.get(itemEl.dataset.id);
      if (!rec) return;
      const action = actionEl.dataset.action;
      if (action === 'view') openDetails(rec);
      else if (action === 'download') downloadRecord(rec);
      else if (action === 'rename') openRename(rec);
      else if (action === 'remove') {
        history.remove(rec.id);
        if (ui.toast) ui.toast.info(t('hist.removedTitle', null, 'Activity removed'), rec.label || rec.fileName);
        render();
      }
    });

    /* --------------------------------- Rendering --------------------------------- */

    function render() {
      const all = history.list();
      const total = all.length;

      if (countEl) {
        countEl.textContent = total
          ? total === 1
            ? t('hist.countOne', { n: total }, `${total} activity`)
            : t('hist.countMany', { n: total }, `${total} activities`)
          : '';
      }
      clearBtns.forEach((btn) => btn.classList.toggle('hidden', total === 0));

      const isEmpty = total === 0;
      if (emptyEl) emptyEl.classList.toggle('hidden', !isEmpty);
      if (toolbarEl) toolbarEl.classList.toggle('hidden', isEmpty);
      listEl.classList.toggle('hidden', isEmpty);

      if (isEmpty) {
        listEl.innerHTML = '';
        if (noResultsEl) noResultsEl.classList.add('hidden');
        return;
      }

      const filtered = filterActivities(all, state);
      const visible = limit > 0 ? filtered.slice(0, limit) : filtered;

      listEl.innerHTML = '';
      visible.forEach((rec) => listEl.appendChild(buildItem(rec)));

      const noResults = filtered.length === 0;
      if (noResultsEl) noResultsEl.classList.toggle('hidden', !noResults);
      listEl.classList.toggle('hidden', noResults);
    }

    history.subscribe(() => render());
    if (PixShrink.i18n && typeof PixShrink.i18n.subscribe === 'function') {
      PixShrink.i18n.subscribe(() => {
        renderFilters();
        render();
      });
    }
    render();

    // Reconcile hasFile flags with IndexedDB once, then re-render if needed.
    if (typeof history.checkAvailability === 'function') {
      history.checkAvailability().then(() => render()).catch(() => {});
    }
  }

  function initAll() {
    document.querySelectorAll('[data-history-dashboard]').forEach(initDashboard);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initAll);
    } else {
      initAll();
    }
  }

  PixShrink.historyUI = {
    FILTERS,
    filterActivities,
    formatDateTime,
    savingsText,
    initDashboard
  };
})(window);
