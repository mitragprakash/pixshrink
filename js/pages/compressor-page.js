/* ==========================================================================
   PixShrink Photo Compressor Page Controller
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  document.addEventListener('DOMContentLoaded', () => {
    const {
      uid,
      formatBytes,
      calcSavings,
      getBaseName,
      buildOutputFilename,
      createTrackedUrl,
      revokeTrackedUrl,
      loadImageFromFile,
      downloadBlob,
      downloadAsZip,
      debounce,
      clamp,
      hasAlphaChannel,
      mimeToExt
    } = PixShrink.utils;
    const { toast, confirmDialog, setDirty } = PixShrink.ui;
    const { createDropzone } = PixShrink.dropzone;
    const { DIMENSION_PRESETS, getRotatedBaseDimensions } = PixShrink.imageResizer;
    const { resolveOutputMime, suggestCompressionSettings } = PixShrink.imageConverter;
    const { QUALITY_PRESETS, compressImage } = PixShrink.imageCompressor;
    const t = (key, vars, fallback) =>
      PixShrink.i18n && typeof PixShrink.i18n.t === 'function'
        ? PixShrink.i18n.t(key, vars)
        : fallback != null
          ? fallback
          : key;

    // DOM refs
    const dropzoneEl = document.getElementById('compDropzone');
    const fileInputEl = document.getElementById('compFileInput');
    const workspaceEl = document.getElementById('compWorkspace');

    const qualityPresetsEl = document.getElementById('qualityPresets');
    const qualitySlider = document.getElementById('qualitySlider');
    const qualityValueLabel = document.getElementById('qualityValueLabel');
    const targetSizeToggle = document.getElementById('targetSizeToggle');
    const targetSizeFields = document.getElementById('targetSizeFields');
    const targetSizeInput = document.getElementById('targetSizeInput');
    const targetSizeUnit = document.getElementById('targetSizeUnit');
    const btnAutoSuggest = document.getElementById('btnAutoSuggest');
    const autoSuggestBanner = document.getElementById('autoSuggestBanner');

    const formatSelect = document.getElementById('formatSelect');
    const formatHint = document.getElementById('formatHint');
    const presetDimensions = document.getElementById('presetDimensions');
    const lockAspectToggle = document.getElementById('lockAspectToggle');
    const resizeWidth = document.getElementById('resizeWidth');
    const resizeHeight = document.getElementById('resizeHeight');
    const scalePresetsEl = document.getElementById('scalePresets');
    const scaleSlider = document.getElementById('scaleSlider');
    const scalePctLabel = document.getElementById('scalePctLabel');
    const btnResetDims = document.getElementById('btnResetDims');

    const btnRotateCCW = document.getElementById('btnRotateCCW');
    const btnRotateCW = document.getElementById('btnRotateCW');
    const btnResetRot = document.getElementById('btnResetRot');
    const customOutputName = document.getElementById('customOutputName');
    const btnResetAll = document.getElementById('btnResetAll');

    const tabSliderView = document.getElementById('tabSliderView');
    const tabSideView = document.getElementById('tabSideView');
    const sliderCompareView = document.getElementById('sliderCompareView');
    const sideCompareView = document.getElementById('sideCompareView');

    const compareStage = document.getElementById('compareStage');
    const compareOverlay = document.getElementById('compareOverlay');
    const compareDivider = document.getElementById('compareDivider');
    const compareOriginalImg = document.getElementById('compareOriginalImg');
    const compareCompressedImg = document.getElementById('compareCompressedImg');
    const afterBadge = document.getElementById('afterBadge');

    const sideOriginalImg = document.getElementById('sideOriginalImg');
    const sideCompressedImg = document.getElementById('sideCompressedImg');
    const sideOrigMeta = document.getElementById('sideOrigMeta');
    const sideCompMeta = document.getElementById('sideCompMeta');

    const statOriginalSize = document.getElementById('statOriginalSize');
    const statCompressedSize = document.getElementById('statCompressedSize');
    const statSavedSize = document.getElementById('statSavedSize');
    const statReductionPct = document.getElementById('statReductionPct');
    const statDimLabel = document.getElementById('statDimLabel');
    const statFormatLabel = document.getElementById('statFormatLabel');
    const visualRatioBar = document.getElementById('visualRatioBar');
    const activeCompressionNote = document.getElementById('activeCompressionNote');

    const batchProgressWrap = document.getElementById('batchProgressWrap');
    const batchProgressText = document.getElementById('batchProgressText');
    const batchProgressPct = document.getElementById('batchProgressPct');
    const batchProgressBar = document.getElementById('batchProgressBar');

    const btnAddMore = document.getElementById('btnAddMore');
    const btnCompressAll = document.getElementById('btnCompressAll');
    const btnDownloadZip = document.getElementById('btnDownloadZip');
    const btnClearAll = document.getElementById('btnClearAll');
    const btnDownloadActive = document.getElementById('btnDownloadActive');

    const queueCountEl = document.getElementById('queueCount');
    const imageQueueList = document.getElementById('imageQueueList');
    const downloadSummaryList = document.getElementById('downloadSummaryList');

    // State
    let items = [];
    let activeId = null;
    let sliderPos = 50;

    // Populate dimension presets
    function populateDimensionPresets() {
      const prevVal = presetDimensions.value;
      presetDimensions.innerHTML = '';
      DIMENSION_PRESETS.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = t(`dim.${p.id}`, null, p.label);
        presetDimensions.appendChild(opt);
      });
      if (prevVal) presetDimensions.value = prevVal;
    }
    populateDimensionPresets();

    function createDefaultSettings(item) {
      return {
        preset: 'medium',
        quality: QUALITY_PRESETS.medium,
        targetEnabled: false,
        targetValue: 150,
        targetUnit: 'KB',
        outputFormat: 'original',
        dimensionPreset: 'original',
        lockAspect: true,
        targetWidth: item.naturalWidth,
        targetHeight: item.naturalHeight,
        scalePercent: 100,
        rotation: 0,
        customBaseName: getBaseName(item.file.name) + '-compressed'
      };
    }

    function getActiveItem() {
      return items.find((x) => x.id === activeId) || null;
    }

    /* ---------------------------- Activity history ---------------------------- */
    function logHistoryQuiet(entry, blob) {
      try {
        if (PixShrink.history) PixShrink.history.log(entry, blob);
      } catch (_) {}
    }

    function normExt(ext) {
      const e = String(ext || '').toLowerCase();
      return e === 'jpeg' ? 'jpg' : e;
    }

    function historyEntryForItem(item, detailSuffix) {
      const s = item.settings || {};
      const outExt = mimeToExt(item.outputMime);
      const inExt = (item.file.name || '').includes('.') ? normExt((item.file.name || '').split('.').pop()) : '';
      const categories = ['compression'];
      const dimsChanged =
        item.compressedWidth !== item.naturalWidth ||
        item.compressedHeight !== item.naturalHeight ||
        Number(s.scalePercent) !== 100;
      if (dimsChanged) categories.push('resizing');
      if (inExt && outExt && normExt(outExt) !== inExt) categories.push('conversion');

      const detailParts = [`${item.usedQuality}% quality`];
      if (s.targetEnabled) detailParts.push(`Target ${s.targetValue} ${s.targetUnit}`);
      if (Number(s.rotation)) detailParts.push(`Rotated ${s.rotation}°`);
      if (detailSuffix) detailParts.push(detailSuffix);
      if (item.note) detailParts.push(item.note);

      return {
        kind: 'photo',
        toolId: 'compressor',
        categories,
        fileName: item.outputFilename,
        originalName: item.file.name,
        originalSize: item.file.size,
        finalSize: item.compressedBlob ? item.compressedBlob.size : null,
        originalFormat: inExt || (item.file.type || '').split('/').pop(),
        outputFormat: outExt,
        originalDims: { w: item.naturalWidth, h: item.naturalHeight },
        finalDims: { w: item.compressedWidth, h: item.compressedHeight },
        details: detailParts.join(' • ')
      };
    }

    function downloadItem(item, detailSuffix) {
      if (!item || !item.compressedBlob) return;
      downloadBlob(item.compressedBlob, item.outputFilename);
      logHistoryQuiet(historyEntryForItem(item, detailSuffix), item.compressedBlob);
    }

    function computeTargetBytes(settings) {
      if (!settings.targetEnabled) return null;
      const val = Number(settings.targetValue);
      if (!Number.isFinite(val) || val <= 0) return null;
      return settings.targetUnit === 'MB' ? Math.round(val * 1024 * 1024) : Math.round(val * 1024);
    }

    async function processItem(item) {
      const s = item.settings;
      const targetBytes = computeTargetBytes(s);
      const res = await compressImage(item.img, {
        originalSize: item.file.size,
        originalMime: item.file.type,
        outputFormat: s.outputFormat,
        quality: s.quality,
        targetWidth: s.targetWidth,
        targetHeight: s.targetHeight,
        scalePercent: s.scalePercent,
        rotation: s.rotation,
        targetBytes
      });

      if (item.compressedUrl) {
        revokeTrackedUrl(item.compressedUrl);
      }
      item.compressedBlob = res.blob;
      item.compressedUrl = createTrackedUrl(res.blob);
      item.compressedWidth = res.width;
      item.compressedHeight = res.height;
      item.outputMime = res.mime;
      item.usedQuality = res.usedQuality;
      item.note = res.note || '';
      item.outputFilename = buildOutputFilename(s.customBaseName, res.mime, '');
    }

    const scheduleActiveRecompress = debounce(async () => {
      const item = getActiveItem();
      if (!item) return;
      try {
        await processItem(item);
        renderPreviewAndStats();
        renderQueue();
        renderDownloads();
      } catch (err) {
        toast.error(t('comp.toastErrCompress', null, 'Compression error'), err.message);
      }
    }, 140);

    async function handleAddedFiles(files) {
      let addedCount = 0;
      for (const file of files) {
        try {
          const loaded = await loadImageFromFile(file);
          const item = {
            id: uid('img'),
            file,
            img: loaded.img,
            originalUrl: loaded.url,
            naturalWidth: loaded.width,
            naturalHeight: loaded.height,
            hasAlpha: hasAlphaChannel(loaded.img),
            compressedBlob: null,
            compressedUrl: null,
            compressedWidth: loaded.width,
            compressedHeight: loaded.height,
            outputMime: resolveOutputMime('original', file.type),
            outputFilename: file.name,
            usedQuality: QUALITY_PRESETS.medium,
            note: '',
            settings: null
          };
          item.settings = createDefaultSettings(item);
          await processItem(item);
          items.push(item);
          if (!activeId) activeId = item.id;
          addedCount++;
        } catch (err) {
          toast.error(t('comp.toastErrLoad', null, 'Could not load image'), err.message);
        }
      }

      if (addedCount > 0) {
        setDirty(true);
        dropzoneEl.classList.add('compact');
        workspaceEl.classList.remove('hidden');
        if (!getActiveItem() && items.length) activeId = items[0].id;
        syncSidebarToActive();
        renderAll();
        toast.success(
          t('comp.toastLoadedTitle', null, 'Images loaded'),
          t('comp.toastLoadedMsg', { n: addedCount }, `Added ${addedCount} image${addedCount > 1 ? 's' : ''} ready for compression.`)
        );
      }
    }

    function syncSidebarToActive() {
      const item = getActiveItem();
      if (!item) return;
      const s = item.settings;

      // Quality
      qualityPresetsEl.querySelectorAll('.chip').forEach((c) => {
        c.classList.toggle('active', c.dataset.preset === s.preset);
      });
      qualitySlider.value = s.quality;
      qualityValueLabel.textContent = `${s.quality}%`;

      targetSizeToggle.checked = s.targetEnabled;
      targetSizeFields.classList.toggle('hidden', !s.targetEnabled);
      targetSizeInput.value = s.targetValue;
      targetSizeUnit.value = s.targetUnit;
      qualitySlider.disabled = s.targetEnabled;

      // Format
      formatSelect.value = s.outputFormat;
      const resolvedMime = resolveOutputMime(s.outputFormat, item.file.type);
      formatHint.textContent =
        resolvedMime === 'image/jpeg'
          ? t(
              'comp.formatHintJpg',
              null,
              'JPG uses a white background for transparent regions and gives maximum photo compression.'
            )
          : t('comp.formatHintAlpha', { ext: mimeToExt(resolvedMime).toUpperCase() }, `${mimeToExt(resolvedMime).toUpperCase()} preserves transparency.`);

      // Dimensions
      presetDimensions.value = s.dimensionPreset;
      lockAspectToggle.checked = s.lockAspect;
      resizeWidth.value = s.targetWidth;
      resizeHeight.value = s.targetHeight;
      scaleSlider.value = s.scalePercent;
      scalePctLabel.textContent = `${s.scalePercent}%`;
      scalePresetsEl.querySelectorAll('.chip').forEach((c) => {
        c.classList.toggle('active', Number(c.dataset.scale) === Number(s.scalePercent));
      });

      customOutputName.value = s.customBaseName;
      autoSuggestBanner.classList.add('hidden');
    }

    function renderPreviewAndStats() {
      const item = getActiveItem();
      if (!item) return;

      compareOriginalImg.src = item.originalUrl;
      compareCompressedImg.src = item.compressedUrl || item.originalUrl;
      sideOriginalImg.src = item.originalUrl;
      sideCompressedImg.src = item.compressedUrl || item.originalUrl;

      const origSize = item.file.size;
      const compSize = item.compressedBlob ? item.compressedBlob.size : origSize;
      const { savedBytes, percent, increased } = calcSavings(origSize, compSize);

      statOriginalSize.textContent = formatBytes(origSize);
      statCompressedSize.textContent = formatBytes(compSize);
      statSavedSize.textContent = increased ? `+${formatBytes(Math.abs(savedBytes))}` : formatBytes(savedBytes);
      statSavedSize.className = `stat-value ${increased ? 'text-danger' : 'text-success'}`;
      statReductionPct.textContent = increased
        ? t('comp.largerPct', { pct: Math.abs(percent).toFixed(1) }, `+${Math.abs(percent).toFixed(1)}% larger`)
        : t('comp.smallerPct', { pct: percent.toFixed(1) }, `${percent.toFixed(1)}% smaller`);
      afterBadge.textContent = t('comp.afterBadge', { size: formatBytes(compSize) }, `Compressed (${formatBytes(compSize)})`);

      sideOrigMeta.textContent = `${item.naturalWidth}×${item.naturalHeight} • ${formatBytes(origSize)}`;
      sideCompMeta.textContent = `${item.compressedWidth}×${item.compressedHeight} • ${formatBytes(compSize)}`;

      statDimLabel.textContent = t(
        'comp.statDimsPrefix',
        { val: `${item.naturalWidth}×${item.naturalHeight} → ${item.compressedWidth}×${item.compressedHeight}` },
        `Dimensions: ${item.naturalWidth}×${item.naturalHeight} → ${item.compressedWidth}×${item.compressedHeight}`
      );
      const outVal = t(
        'comp.statOutputVal',
        { ext: mimeToExt(item.outputMime).toUpperCase(), q: item.usedQuality },
        `${mimeToExt(item.outputMime).toUpperCase()} (${item.usedQuality}% quality)`
      );
      statFormatLabel.textContent = t('comp.statOutputPrefix', { val: outVal }, `Output: ${outVal}`);

      const ratioPct = origSize > 0 ? clamp((compSize / origSize) * 100, 3, 100) : 100;
      visualRatioBar.style.width = `${ratioPct}%`;
      activeCompressionNote.textContent = item.note || '';
    }

    function renderQueue() {
      queueCountEl.textContent = String(items.length);
      imageQueueList.innerHTML = '';

      items.forEach((item) => {
        const compSize = item.compressedBlob ? item.compressedBlob.size : item.file.size;
        const { percent, increased } = calcSavings(item.file.size, compSize);

        const card = document.createElement('div');
        card.className = `file-card ${item.id === activeId ? 'active' : ''}`;
        card.style.cursor = 'pointer';

        const thumb = document.createElement('img');
        thumb.className = 'file-thumb';
        thumb.src = item.originalUrl;
        thumb.alt = item.file.name;

        const info = document.createElement('div');
        info.style.minWidth = '0';

        const title = document.createElement('div');
        title.style.fontWeight = '700';
        title.style.fontSize = '0.9rem';
        title.style.overflow = 'hidden';
        title.style.textOverflow = 'ellipsis';
        title.style.whiteSpace = 'nowrap';
        title.textContent = item.file.name;

        const meta = document.createElement('div');
        meta.className = 'text-muted';
        meta.style.fontSize = '0.78rem';
        meta.style.marginTop = '2px';
        meta.textContent = `${item.naturalWidth}×${item.naturalHeight} • ${(item.file.type || 'image').replace('image/', '').toUpperCase()} • ${formatBytes(item.file.size)} → ${formatBytes(compSize)}`;

        const badgeRow = document.createElement('div');
        badgeRow.style.marginTop = '5px';
        badgeRow.style.display = 'flex';
        badgeRow.style.gap = '6px';
        const savingsBadge = document.createElement('span');
        savingsBadge.className = `badge ${increased ? 'badge-warning' : 'badge-success'}`;
        savingsBadge.textContent = increased
          ? `+${Math.abs(percent).toFixed(1)}%`
          : t('comp.savedBadge', { pct: percent.toFixed(1) }, `-${percent.toFixed(1)}% saved`);
        badgeRow.appendChild(savingsBadge);

        info.appendChild(title);
        info.appendChild(meta);
        info.appendChild(badgeRow);

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.gap = '6px';

        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'btn btn-soft btn-sm';
        dlBtn.textContent = t('common.download', null, 'Download');
        dlBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          downloadItem(item);
        });

        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'btn btn-danger btn-sm';
        rmBtn.setAttribute('aria-label', t('comp.removeItemAria', { name: item.file.name }, `Remove ${item.file.name}`));
        rmBtn.textContent = t('common.remove', null, 'Remove');
        rmBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          removeItem(item.id);
        });

        actions.appendChild(dlBtn);
        actions.appendChild(rmBtn);

        card.addEventListener('click', () => {
          activeId = item.id;
          syncSidebarToActive();
          renderAll();
        });

        card.appendChild(thumb);
        card.appendChild(info);
        card.appendChild(actions);
        imageQueueList.appendChild(card);
      });
    }

    function renderDownloads() {
      downloadSummaryList.innerHTML = '';
      items.forEach((item) => {
        const compSize = item.compressedBlob ? item.compressedBlob.size : item.file.size;
        const { savedBytes, percent, increased } = calcSavings(item.file.size, compSize);

        const row = document.createElement('div');
        row.className = 'download-row';

        const origCol = document.createElement('div');
        origCol.innerHTML = `<div class="text-muted" style="font-size:0.72rem;">${escapeHtml(t('comp.colOriginal', null, 'Original'))}</div><div style="font-weight:600; word-break:break-all;">${escapeHtml(item.file.name)}</div>`;

        const outCol = document.createElement('div');
        outCol.innerHTML = `<div class="text-muted" style="font-size:0.72rem;">${escapeHtml(t('comp.colOutputFile', null, 'Output File'))}</div><div style="font-weight:600; color:var(--color-primary); word-break:break-all;">${escapeHtml(item.outputFilename)}</div>`;

        const sizeCol = document.createElement('div');
        sizeCol.innerHTML = `<div class="text-muted" style="font-size:0.72rem;">${escapeHtml(t('comp.colOrigFinal', null, 'Original → Final'))}</div><div class="mono">${formatBytes(item.file.size)} → <strong>${formatBytes(compSize)}</strong></div>`;

        const saveCol = document.createElement('div');
        saveCol.innerHTML = `<div class="text-muted" style="font-size:0.72rem;">${escapeHtml(t('comp.colSaved', null, 'Saved'))}</div><div class="${increased ? 'text-danger' : 'text-success'}" style="font-weight:700;">${increased ? '+' : ''}${formatBytes(Math.abs(savedBytes))} (${percent.toFixed(1)}%)</div>`;

        const dlCol = document.createElement('div');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-primary btn-sm';
        btn.textContent = t('common.download', null, 'Download');
        btn.addEventListener('click', () => {
          downloadItem(item);
        });
        dlCol.appendChild(btn);

        row.appendChild(origCol);
        row.appendChild(outCol);
        row.appendChild(sizeCol);
        row.appendChild(saveCol);
        row.appendChild(dlCol);
        downloadSummaryList.appendChild(row);
      });
    }

    function escapeHtml(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    }

    function renderAll() {
      renderPreviewAndStats();
      renderQueue();
      renderDownloads();
    }

    function removeItem(id) {
      const idx = items.findIndex((x) => x.id === id);
      if (idx === -1) return;
      const [removed] = items.splice(idx, 1);
      revokeTrackedUrl(removed.originalUrl);
      revokeTrackedUrl(removed.compressedUrl);

      if (!items.length) {
        activeId = null;
        setDirty(false);
        dropzoneEl.classList.remove('compact');
        workspaceEl.classList.add('hidden');
        return;
      }
      if (activeId === id) {
        activeId = items[Math.max(0, idx - 1)].id;
        syncSidebarToActive();
      }
      renderAll();
    }

    // Dropzone init
    const dz = createDropzone({
      element: dropzoneEl,
      input: fileInputEl,
      multiple: true,
      mode: 'image',
      onFiles: handleAddedFiles
    });

    btnAddMore.addEventListener('click', () => dz && dz.openPicker());

    // Comparison Slider Interaction
    function setSliderPosition(pct) {
      sliderPos = clamp(pct, 0, 100);
      compareOverlay.style.clipPath = `inset(0 0 0 ${sliderPos}%)`;
      compareDivider.style.left = `${sliderPos}%`;
      compareDivider.setAttribute('aria-valuenow', String(Math.round(sliderPos)));
    }

    let isSliding = false;
    function updateSlideFromClientX(clientX) {
      const rect = compareStage.getBoundingClientRect();
      if (!rect.width) return;
      const pct = ((clientX - rect.left) / rect.width) * 100;
      setSliderPosition(pct);
    }

    compareDivider.addEventListener('pointerdown', (e) => {
      isSliding = true;
      compareDivider.setPointerCapture(e.pointerId);
    });
    compareStage.addEventListener('pointerdown', (e) => {
      isSliding = true;
      updateSlideFromClientX(e.clientX);
    });
    global.addEventListener('pointermove', (e) => {
      if (isSliding) updateSlideFromClientX(e.clientX);
    });
    global.addEventListener('pointerup', () => {
      isSliding = false;
    });
    compareDivider.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') setSliderPosition(sliderPos - 3);
      if (e.key === 'ArrowRight') setSliderPosition(sliderPos + 3);
    });

    tabSliderView.addEventListener('click', () => {
      tabSliderView.classList.add('active');
      tabSideView.classList.remove('active');
      sliderCompareView.classList.remove('hidden');
      sideCompareView.classList.add('hidden');
    });

    tabSideView.addEventListener('click', () => {
      tabSideView.classList.add('active');
      tabSliderView.classList.remove('active');
      sideCompareView.classList.remove('hidden');
      sliderCompareView.classList.add('hidden');
    });

    // Quality controls
    qualityPresetsEl.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      const item = getActiveItem();
      if (!chip || !item) return;

      const preset = chip.dataset.preset;
      item.settings.preset = preset;
      if (QUALITY_PRESETS[preset]) {
        item.settings.quality = QUALITY_PRESETS[preset];
        qualitySlider.value = item.settings.quality;
        qualityValueLabel.textContent = `${item.settings.quality}%`;
      }
      qualityPresetsEl.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      scheduleActiveRecompress();
    });

    qualitySlider.addEventListener('input', () => {
      const item = getActiveItem();
      if (!item) return;
      item.settings.quality = Number(qualitySlider.value);
      item.settings.preset = 'custom';
      qualityValueLabel.textContent = `${item.settings.quality}%`;
      qualityPresetsEl.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.preset === 'custom'));
      scheduleActiveRecompress();
    });

    targetSizeToggle.addEventListener('change', () => {
      const item = getActiveItem();
      if (!item) return;
      item.settings.targetEnabled = targetSizeToggle.checked;
      targetSizeFields.classList.toggle('hidden', !targetSizeToggle.checked);
      qualitySlider.disabled = targetSizeToggle.checked;
      scheduleActiveRecompress();
    });

    targetSizeInput.addEventListener('input', () => {
      const item = getActiveItem();
      if (!item) return;
      item.settings.targetValue = Number(targetSizeInput.value) || 100;
      scheduleActiveRecompress();
    });

    targetSizeUnit.addEventListener('change', () => {
      const item = getActiveItem();
      if (!item) return;
      item.settings.targetUnit = targetSizeUnit.value;
      scheduleActiveRecompress();
    });

    btnAutoSuggest.addEventListener('click', () => {
      const item = getActiveItem();
      if (!item) return;
      const suggestion = suggestCompressionSettings({
        width: item.naturalWidth,
        height: item.naturalHeight,
        fileSize: item.file.size,
        mime: item.file.type,
        hasAlpha: item.hasAlpha
      });

      item.settings.outputFormat = suggestion.format;
      item.settings.quality = suggestion.quality;
      item.settings.preset = 'custom';
      item.settings.targetEnabled = false;
      item.settings.scalePercent = suggestion.scalePercent;

      const base = getRotatedBaseDimensions(item.naturalWidth, item.naturalHeight, item.settings.rotation);
      item.settings.targetWidth = Math.round((base.width * suggestion.scalePercent) / 100);
      item.settings.targetHeight = Math.round((base.height * suggestion.scalePercent) / 100);
      item.settings.dimensionPreset = suggestion.scalePercent === 100 ? 'original' : 'custom';

      syncSidebarToActive();
      autoSuggestBanner.textContent = suggestion.summary;
      autoSuggestBanner.classList.remove('hidden');
      scheduleActiveRecompress();
    });

    // Format
    formatSelect.addEventListener('change', () => {
      const item = getActiveItem();
      if (!item) return;
      item.settings.outputFormat = formatSelect.value;
      syncSidebarToActive();
      scheduleActiveRecompress();
    });

    // Dimensions & Scale
    presetDimensions.addEventListener('change', () => {
      const item = getActiveItem();
      if (!item) return;
      const val = presetDimensions.value;
      item.settings.dimensionPreset = val;
      const preset = DIMENSION_PRESETS.find((p) => p.id === val);
      const base = getRotatedBaseDimensions(item.naturalWidth, item.naturalHeight, item.settings.rotation);

      if (val === 'original') {
        item.settings.targetWidth = base.width;
        item.settings.targetHeight = base.height;
        item.settings.scalePercent = 100;
      } else if (preset && preset.width && preset.height) {
        item.settings.targetWidth = preset.width;
        item.settings.targetHeight = preset.height;
        item.settings.scalePercent = Math.round((preset.width / base.width) * 100);
      }
      syncSidebarToActive();
      scheduleActiveRecompress();
    });

    lockAspectToggle.addEventListener('change', () => {
      const item = getActiveItem();
      if (item) item.settings.lockAspect = lockAspectToggle.checked;
    });

    resizeWidth.addEventListener('input', () => {
      const item = getActiveItem();
      if (!item) return;
      const w = Math.max(1, Number(resizeWidth.value) || 1);
      item.settings.targetWidth = w;
      item.settings.dimensionPreset = 'custom';
      presetDimensions.value = 'custom';
      if (item.settings.lockAspect) {
        const base = getRotatedBaseDimensions(item.naturalWidth, item.naturalHeight, item.settings.rotation);
        const h = Math.max(1, Math.round((w / base.width) * base.height));
        item.settings.targetHeight = h;
        resizeHeight.value = h;
      }
      scheduleActiveRecompress();
    });

    resizeHeight.addEventListener('input', () => {
      const item = getActiveItem();
      if (!item) return;
      const h = Math.max(1, Number(resizeHeight.value) || 1);
      item.settings.targetHeight = h;
      item.settings.dimensionPreset = 'custom';
      presetDimensions.value = 'custom';
      if (item.settings.lockAspect) {
        const base = getRotatedBaseDimensions(item.naturalWidth, item.naturalHeight, item.settings.rotation);
        const w = Math.max(1, Math.round((h / base.height) * base.width));
        item.settings.targetWidth = w;
        resizeWidth.value = w;
      }
      scheduleActiveRecompress();
    });

    function applyScalePercent(pct) {
      const item = getActiveItem();
      if (!item) return;
      const clamped = clamp(Number(pct) || 100, 10, 100);
      item.settings.scalePercent = clamped;
      item.settings.dimensionPreset = clamped === 100 ? 'original' : 'custom';
      const base = getRotatedBaseDimensions(item.naturalWidth, item.naturalHeight, item.settings.rotation);
      item.settings.targetWidth = Math.max(1, Math.round((base.width * clamped) / 100));
      item.settings.targetHeight = Math.max(1, Math.round((base.height * clamped) / 100));
      syncSidebarToActive();
      scheduleActiveRecompress();
    }

    scalePresetsEl.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (chip) applyScalePercent(chip.dataset.scale);
    });

    scaleSlider.addEventListener('input', () => {
      applyScalePercent(scaleSlider.value);
    });

    btnResetDims.addEventListener('click', () => {
      applyScalePercent(100);
    });

    // Rotation & Naming
    function rotateActive(delta) {
      const item = getActiveItem();
      if (!item) return;
      item.settings.rotation = (((item.settings.rotation + delta) % 360) + 360) % 360;
      const base = getRotatedBaseDimensions(item.naturalWidth, item.naturalHeight, item.settings.rotation);
      item.settings.targetWidth = Math.round((base.width * item.settings.scalePercent) / 100);
      item.settings.targetHeight = Math.round((base.height * item.settings.scalePercent) / 100);
      syncSidebarToActive();
      scheduleActiveRecompress();
    }

    btnRotateCCW.addEventListener('click', () => rotateActive(-90));
    btnRotateCW.addEventListener('click', () => rotateActive(90));
    btnResetRot.addEventListener('click', () => {
      const item = getActiveItem();
      if (!item) return;
      item.settings.rotation = 0;
      const base = getRotatedBaseDimensions(item.naturalWidth, item.naturalHeight, 0);
      item.settings.targetWidth = Math.round((base.width * item.settings.scalePercent) / 100);
      item.settings.targetHeight = Math.round((base.height * item.settings.scalePercent) / 100);
      syncSidebarToActive();
      scheduleActiveRecompress();
    });

    customOutputName.addEventListener('input', () => {
      const item = getActiveItem();
      if (!item) return;
      item.settings.customBaseName = customOutputName.value;
      item.outputFilename = buildOutputFilename(customOutputName.value, item.outputMime, '');
      renderDownloads();
    });

    btnResetAll.addEventListener('click', async () => {
      const item = getActiveItem();
      if (!item) return;
      item.settings = createDefaultSettings(item);
      syncSidebarToActive();
      await processItem(item);
      renderAll();
      toast.info(
        t('comp.toastResetTitle', null, 'Settings reset'),
        t('comp.toastResetMsg', { name: item.file.name }, `Restored defaults for ${item.file.name}`)
      );
    });

    // Batch Compress All (applies current active settings or re-runs all)
    btnCompressAll.addEventListener('click', async () => {
      if (!items.length) return;
      const active = getActiveItem();
      batchProgressWrap.classList.remove('hidden');
      btnCompressAll.disabled = true;

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (active && it.id !== active.id) {
          // Sync quality/format/target mode from active image to batch items while keeping each image's own aspect dimensions unless preset used
          it.settings.preset = active.settings.preset;
          it.settings.quality = active.settings.quality;
          it.settings.targetEnabled = active.settings.targetEnabled;
          it.settings.targetValue = active.settings.targetValue;
          it.settings.targetUnit = active.settings.targetUnit;
          it.settings.outputFormat = active.settings.outputFormat;
          it.settings.scalePercent = active.settings.scalePercent;
          const base = getRotatedBaseDimensions(it.naturalWidth, it.naturalHeight, it.settings.rotation);
          it.settings.targetWidth = Math.round((base.width * it.settings.scalePercent) / 100);
          it.settings.targetHeight = Math.round((base.height * it.settings.scalePercent) / 100);
        }
        await processItem(it);
        const pct = Math.round(((i + 1) / items.length) * 100);
        batchProgressBar.style.width = `${pct}%`;
        batchProgressPct.textContent = `${pct}%`;
        batchProgressText.textContent = t(
          'comp.progressItem',
          { i: i + 1, total: items.length, name: it.file.name },
          `Compressed ${i + 1} of ${items.length}: ${it.file.name}`
        );
      }

      btnCompressAll.disabled = false;
      renderAll();
      toast.success(
        t('comp.toastBatchTitle', null, 'Batch complete'),
        t('comp.toastBatchMsg', { n: items.length }, `Processed ${items.length} image${items.length > 1 ? 's' : ''}.`)
      );
      setTimeout(() => batchProgressWrap.classList.add('hidden'), 1800);
    });

    btnDownloadActive.addEventListener('click', () => {
      downloadItem(getActiveItem());
    });

    btnDownloadZip.addEventListener('click', async () => {
      if (!items.length) return;
      try {
        const archiveItems = items
          .filter((it) => it.compressedBlob)
          .map((it) => ({ blob: it.compressedBlob, filename: it.outputFilename }));
        await downloadAsZip(archiveItems, 'pixshrink-compressed-images.zip');
        toast.success(
          t('comp.toastZipTitle', null, 'ZIP ready'),
          t('comp.toastZipMsg', { n: archiveItems.length }, `Downloaded ${archiveItems.length} compressed images.`)
        );
        items
          .filter((it) => it.compressedBlob)
          .forEach((it) =>
            logHistoryQuiet(
              historyEntryForItem(it, `Included in ZIP batch (${archiveItems.length} files)`),
              it.compressedBlob
            )
          );
      } catch (err) {
        toast.error(t('comp.toastZipFail', null, 'ZIP export failed'), err.message);
        try {
          if (PixShrink.history) {
            PixShrink.history.logFailed({
              kind: 'photo',
              toolId: 'compressor',
              categories: ['compression'],
              fileName: 'pixshrink-compressed-images.zip',
              originalName: `${items.length} image${items.length === 1 ? '' : 's'}`,
              details: err.message
            });
          }
        } catch (_) {}
      }
    });

    btnClearAll.addEventListener('click', async () => {
      if (!items.length) return;
      const ok = await confirmDialog({
        title: t('comp.clearConfirmTitle', null, 'Clear all uploaded images?'),
        message: t('comp.clearConfirmMsg', null, 'This removes all queued images and compressed previews from browser memory.'),
        confirmText: t('common.clearAll', null, 'Clear All'),
        danger: true
      });
      if (!ok) return;
      items.forEach((it) => {
        revokeTrackedUrl(it.originalUrl);
        revokeTrackedUrl(it.compressedUrl);
      });
      items = [];
      activeId = null;
      setDirty(false);
      dropzoneEl.classList.remove('compact');
      workspaceEl.classList.add('hidden');
      toast.info(t('comp.toastClearedTitle', null, 'Cleared'), t('comp.toastClearedMsg', null, 'All images removed from memory.'));
    });

    if (PixShrink.i18n && typeof PixShrink.i18n.subscribe === 'function') {
      PixShrink.i18n.subscribe(() => {
        populateDimensionPresets();
        if (items.length) {
          syncSidebarToActive();
          renderAll();
        }
      });
    }
  });
})(window);
