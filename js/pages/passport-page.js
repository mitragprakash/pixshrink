/* ==========================================================================
   PixShrink Passport Photo Page Controller
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  document.addEventListener('DOMContentLoaded', () => {
    const { loadImageFromFile, revokeTrackedUrl, canvasToBlob, downloadBlob, buildOutputFilename, getFileExtension, mimeToExt, clamp } = PixShrink.utils;
    const { toast, setDirty } = PixShrink.ui;
    const { createDropzone } = PixShrink.dropzone;
    const { PASSPORT_PRESETS, mmToPx, renderPassportPhotoCanvas, renderA4SheetCanvas } = PixShrink.passportPhoto;
    const t = (key, vars, fallback) =>
      PixShrink.i18n && typeof PixShrink.i18n.t === 'function'
        ? PixShrink.i18n.t(key, vars)
        : fallback != null
          ? fallback
          : key;

    const dropzoneEl = document.getElementById('passDropzone');
    const fileInputEl = document.getElementById('passFileInput');
    const workspaceEl = document.getElementById('passWorkspace');

    const passPresetSelect = document.getElementById('passPresetSelect');
    const passPresetNote = document.getElementById('passPresetNote');
    const passWidthMm = document.getElementById('passWidthMm');
    const passHeightMm = document.getElementById('passHeightMm');
    const passDpiSelect = document.getElementById('passDpiSelect');
    const passPixelDimBadge = document.getElementById('passPixelDimBadge');

    const passZoomSlider = document.getElementById('passZoomSlider');
    const passZoomLabel = document.getElementById('passZoomLabel');
    const btnZoomOut = document.getElementById('btnZoomOut');
    const btnZoomIn = document.getElementById('btnZoomIn');
    const passRotSlider = document.getElementById('passRotSlider');
    const passRotLabel = document.getElementById('passRotLabel');
    const btnPassRotCCW = document.getElementById('btnPassRotCCW');
    const btnPassRotCW = document.getElementById('btnPassRotCW');
    const passGuidesToggle = document.getElementById('passGuidesToggle');
    const btnPassReset = document.getElementById('btnPassReset');

    const passBgPresets = document.getElementById('passBgPresets');
    const passBgColor = document.getElementById('passBgColor');

    const passSheetCopies = document.getElementById('passSheetCopies');
    const passSheetGap = document.getElementById('passSheetGap');
    const passCutGuides = document.getElementById('passCutGuides');
    const passMaxHint = document.getElementById('passMaxHint');

    const tabSingleView = document.getElementById('tabSingleView');
    const tabSheetView = document.getElementById('tabSheetView');
    const passSingleStage = document.getElementById('passSingleStage');
    const passSheetStage = document.getElementById('passSheetStage');
    const passPreviewCanvas = document.getElementById('passPreviewCanvas');
    const passSheetCanvas = document.getElementById('passSheetCanvas');
    const passSheetMeta = document.getElementById('passSheetMeta');

    const btnPassReplace = document.getElementById('btnPassReplace');
    const passFormatSelect = document.getElementById('passFormatSelect');
    const btnDlSingle = document.getElementById('btnDlSingle');
    const btnDlSheet = document.getElementById('btnDlSheet');

    // Populate presets
    function populatePresets() {
      const prev = passPresetSelect.value || PASSPORT_PRESETS[0].id;
      passPresetSelect.innerHTML = '';
      PASSPORT_PRESETS.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = t(`pass.preset.${p.id}`, null, p.label);
        passPresetSelect.appendChild(opt);
      });
      passPresetSelect.value = prev;
      const activePreset = PASSPORT_PRESETS.find((x) => x.id === passPresetSelect.value) || PASSPORT_PRESETS[0];
      passPresetNote.textContent = t(`pass.preset.${activePreset.id}.note`, null, activePreset.note);
    }
    populatePresets();

    let currentImg = null;
    let currentUrl = null;
    let currentFile = null;
    let currentOrigDims = null;
    let currentFileName = 'passport-photo';
    let state = {
      widthMm: 35,
      heightMm: 45,
      dpi: 300,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      bgColor: '#ffffff',
      showGuides: true,
      copies: 8,
      gapMm: 4,
      showCutGuides: true
    };

    function getTargetPx() {
      return {
        w: mmToPx(state.widthMm, state.dpi),
        h: mmToPx(state.heightMm, state.dpi)
      };
    }

    function renderAll() {
      const { w, h } = getTargetPx();
      passPixelDimBadge.textContent = `${w} × ${h} px @ ${state.dpi} DPI`;
      if (!currentImg) return;

      // Single preview (with guides if enabled)
      const previewOut = renderPassportPhotoCanvas(currentImg, {
        widthPx: w,
        heightPx: h,
        zoom: state.zoom,
        offsetX: state.offsetX,
        offsetY: state.offsetY,
        rotationDeg: state.rotation,
        bgColor: state.bgColor,
        showGuides: state.showGuides
      });
      passPreviewCanvas.width = previewOut.width;
      passPreviewCanvas.height = previewOut.height;
      passPreviewCanvas.getContext('2d').drawImage(previewOut, 0, 0);

      // Clean exportable single photo (no guides)
      const cleanSingle = renderPassportPhotoCanvas(currentImg, {
        widthPx: w,
        heightPx: h,
        zoom: state.zoom,
        offsetX: state.offsetX,
        offsetY: state.offsetY,
        rotationDeg: state.rotation,
        bgColor: state.bgColor,
        showGuides: false
      });

      const sheetRes = renderA4SheetCanvas(cleanSingle, {
        dpi: state.dpi,
        copies: state.copies,
        gapMm: state.gapMm,
        showCutGuides: state.showCutGuides
      });

      passSheetCanvas.width = sheetRes.canvas.width;
      passSheetCanvas.height = sheetRes.canvas.height;
      passSheetCanvas.getContext('2d').drawImage(sheetRes.canvas, 0, 0);
      passMaxHint.textContent = t('pass.maxHint', { n: sheetRes.maxSlots }, `Max ${sheetRes.maxSlots}`);
      passSheetMeta.textContent = t(
        'pass.sheetMeta',
        {
          w: sheetRes.sheetW,
          h: sheetRes.sheetH,
          dpi: state.dpi,
          placed: sheetRes.placed,
          max: sheetRes.maxSlots,
          cols: sheetRes.cols,
          rows: sheetRes.rows
        },
        `A4 Sheet (${sheetRes.sheetW}×${sheetRes.sheetH} px @ ${state.dpi} DPI) • Showing ${sheetRes.placed} of ${sheetRes.maxSlots} slots (${sheetRes.cols}×${sheetRes.rows})`
      );
    }

    const dz = createDropzone({
      element: dropzoneEl,
      input: fileInputEl,
      multiple: false,
      mode: 'image',
      onFiles: async (files) => {
        try {
          const loaded = await loadImageFromFile(files[0]);
          if (currentUrl) revokeTrackedUrl(currentUrl);
          currentImg = loaded.img;
          currentUrl = loaded.url;
          currentFile = files[0];
          currentOrigDims = { w: loaded.width, h: loaded.height };
          currentFileName = files[0].name;
          state.offsetX = 0;
          state.offsetY = 0;
          state.zoom = 1;
          state.rotation = 0;
          passZoomSlider.value = 100;
          passZoomLabel.textContent = '100%';
          passRotSlider.value = 0;
          passRotLabel.textContent = '0°';

          setDirty(true);
          dropzoneEl.classList.add('hidden');
          workspaceEl.classList.remove('hidden');
          renderAll();
          toast.success(
            t('pass.toastLoadedTitle', null, 'Photo loaded'),
            t('pass.toastLoadedMsg', null, 'Drag the photo inside the frame to position it.')
          );
        } catch (err) {
          toast.error(t('common.uploadError', null, 'Upload error'), err.message);
        }
      }
    });

    btnPassReplace.addEventListener('click', () => dz && dz.openPicker());

    // Drag to pan inside canvas
    let dragging = false;
    let lastClientX = 0;
    let lastClientY = 0;

    passPreviewCanvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      passPreviewCanvas.style.cursor = 'grabbing';
      passPreviewCanvas.setPointerCapture(e.pointerId);
    });

    global.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const rect = passPreviewCanvas.getBoundingClientRect();
      const scaleX = passPreviewCanvas.width / Math.max(1, rect.width);
      const scaleY = passPreviewCanvas.height / Math.max(1, rect.height);
      state.offsetX += (e.clientX - lastClientX) * scaleX;
      state.offsetY += (e.clientY - lastClientY) * scaleY;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      renderAll();
    });

    global.addEventListener('pointerup', () => {
      dragging = false;
      passPreviewCanvas.style.cursor = 'grab';
    });

    // Controls
    passPresetSelect.addEventListener('change', () => {
      const p = PASSPORT_PRESETS.find((x) => x.id === passPresetSelect.value);
      if (!p) return;
      passPresetNote.textContent = t(`pass.preset.${p.id}.note`, null, p.note);
      if (p.id !== 'custom') {
        state.widthMm = p.widthMm;
        state.heightMm = p.heightMm;
        passWidthMm.value = p.widthMm;
        passHeightMm.value = p.heightMm;
      }
      renderAll();
    });

    passWidthMm.addEventListener('input', () => {
      state.widthMm = clamp(Number(passWidthMm.value) || 35, 10, 180);
      passPresetSelect.value = 'custom';
      renderAll();
    });

    passHeightMm.addEventListener('input', () => {
      state.heightMm = clamp(Number(passHeightMm.value) || 45, 10, 180);
      passPresetSelect.value = 'custom';
      renderAll();
    });

    passDpiSelect.addEventListener('change', () => {
      state.dpi = Number(passDpiSelect.value) || 300;
      renderAll();
    });

    function setZoomPct(pct) {
      const c = clamp(pct, 40, 300);
      state.zoom = c / 100;
      passZoomSlider.value = c;
      passZoomLabel.textContent = `${c}%`;
      renderAll();
    }

    passZoomSlider.addEventListener('input', () => setZoomPct(Number(passZoomSlider.value)));
    btnZoomOut.addEventListener('click', () => setZoomPct(Number(passZoomSlider.value) - 10));
    btnZoomIn.addEventListener('click', () => setZoomPct(Number(passZoomSlider.value) + 10));

    passRotSlider.addEventListener('input', () => {
      state.rotation = Number(passRotSlider.value);
      passRotLabel.textContent = `${state.rotation}°`;
      renderAll();
    });
    btnPassRotCCW.addEventListener('click', () => {
      state.rotation = state.rotation - 90;
      passRotLabel.textContent = `${state.rotation}°`;
      renderAll();
    });
    btnPassRotCW.addEventListener('click', () => {
      state.rotation = state.rotation + 90;
      passRotLabel.textContent = `${state.rotation}°`;
      renderAll();
    });

    passGuidesToggle.addEventListener('change', () => {
      state.showGuides = passGuidesToggle.checked;
      renderAll();
    });

    btnPassReset.addEventListener('click', () => {
      state.zoom = 1;
      state.offsetX = 0;
      state.offsetY = 0;
      state.rotation = 0;
      passZoomSlider.value = 100;
      passZoomLabel.textContent = '100%';
      passRotSlider.value = 0;
      passRotLabel.textContent = '0°';
      renderAll();
    });

    passBgPresets.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      state.bgColor = chip.dataset.bg;
      passBgColor.value = state.bgColor;
      passBgPresets.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      renderAll();
    });

    passBgColor.addEventListener('input', () => {
      state.bgColor = passBgColor.value;
      passBgPresets.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      renderAll();
    });

    passSheetCopies.addEventListener('input', () => {
      state.copies = clamp(Number(passSheetCopies.value) || 1, 1, 48);
      renderAll();
    });
    passSheetGap.addEventListener('input', () => {
      state.gapMm = clamp(Number(passSheetGap.value) || 0, 0, 20);
      renderAll();
    });
    passCutGuides.addEventListener('change', () => {
      state.showCutGuides = passCutGuides.checked;
      renderAll();
    });

    tabSingleView.addEventListener('click', () => {
      tabSingleView.classList.add('active');
      tabSheetView.classList.remove('active');
      passSingleStage.classList.remove('hidden');
      passSheetStage.classList.add('hidden');
    });

    tabSheetView.addEventListener('click', () => {
      tabSheetView.classList.add('active');
      tabSingleView.classList.remove('active');
      passSheetStage.classList.remove('hidden');
      passSingleStage.classList.add('hidden');
    });

    function passportHistoryBase(mime, outName, finalDims, details) {
      const normExt = (e) => (String(e || '').toLowerCase() === 'jpeg' ? 'jpg' : String(e || '').toLowerCase());
      const inExt = currentFile ? getFileExtension(currentFile.name) : '';
      const outExt = mimeToExt(mime);
      const categories = ['editing', 'resizing'];
      if (inExt && normExt(inExt) !== normExt(outExt)) categories.push('conversion');
      return {
        kind: 'photo',
        toolId: 'passport',
        categories,
        fileName: outName,
        originalName: currentFile ? currentFile.name : currentFileName,
        originalSize: currentFile ? currentFile.size : null,
        originalFormat: inExt || (currentFile ? (currentFile.type || '').split('/').pop() : ''),
        outputFormat: outExt,
        originalDims: currentOrigDims,
        finalDims,
        details
      };
    }

    btnDlSingle.addEventListener('click', async () => {
      if (!currentImg) return;
      const mime = passFormatSelect.value;
      const outName = buildOutputFilename(currentFileName, mime, '-passport');
      const preset = PASSPORT_PRESETS.find((p) => p.id === passPresetSelect.value);
      const detailParts = [
        `Passport photo • ${state.widthMm}×${state.heightMm} mm @ ${state.dpi} DPI`
      ];
      if (preset) detailParts.push(preset.label);
      if (state.rotation) detailParts.push(`Rotated ${state.rotation}°`);
      let baseEntry = null;
      try {
        const { w, h } = getTargetPx();
        const cleanCanvas = renderPassportPhotoCanvas(currentImg, {
          widthPx: w,
          heightPx: h,
          zoom: state.zoom,
          offsetX: state.offsetX,
          offsetY: state.offsetY,
          rotationDeg: state.rotation,
          bgColor: state.bgColor,
          showGuides: false
        });
        baseEntry = passportHistoryBase(mime, outName, { w, h }, detailParts.join(' • '));
        const blob = await canvasToBlob(cleanCanvas, mime, 0.95);
        downloadBlob(blob, outName);
        toast.success(
          t('pass.toastSingleOk', null, 'Passport photo downloaded'),
          t('pass.toastSingleMsg', { w, h }, `${w}×${h} px saved.`)
        );
        try {
          if (PixShrink.history) PixShrink.history.log({ ...baseEntry, finalSize: blob.size }, blob);
        } catch (_) {}
      } catch (err) {
        toast.error(t('pass.toastSingleErr', null, 'Passport export failed'), err.message);
        try {
          if (PixShrink.history) {
            const failed = baseEntry || passportHistoryBase(mime, outName, null, detailParts.join(' • '));
            PixShrink.history.logFailed({ ...failed, details: `${failed.details} • ${err.message}` });
          }
        } catch (_) {}
      }
    });

    btnDlSheet.addEventListener('click', async () => {
      if (!currentImg) return;
      const mime = passFormatSelect.value;
      const outName = buildOutputFilename(currentFileName, mime, '-a4-sheet');
      const details = `A4 print sheet • ${state.copies} copies • ${state.widthMm}×${state.heightMm} mm @ ${state.dpi} DPI`;
      const baseEntry = passportHistoryBase(
        mime,
        outName,
        { w: passSheetCanvas.width, h: passSheetCanvas.height },
        details
      );
      try {
        const blob = await canvasToBlob(passSheetCanvas, mime, 0.95);
        downloadBlob(blob, outName);
        toast.success(
          t('pass.toastSheetOk', null, 'A4 print sheet downloaded'),
          t('pass.toastSheetMsg', null, 'Ready for printing at your chosen DPI.')
        );
        try {
          if (PixShrink.history) PixShrink.history.log({ ...baseEntry, finalSize: blob.size }, blob);
        } catch (_) {}
      } catch (err) {
        toast.error(t('pass.toastSheetErr', null, 'A4 sheet export failed'), err.message);
        try {
          if (PixShrink.history) {
            PixShrink.history.logFailed({ ...baseEntry, details: `${details} • ${err.message}` });
          }
        } catch (_) {}
      }
    });

    if (PixShrink.i18n && typeof PixShrink.i18n.subscribe === 'function') {
      PixShrink.i18n.subscribe(() => {
        populatePresets();
        renderAll();
      });
    }
  });
})(window);
