/* ==========================================================================
   PixShrink Image Cropper Page Controller
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  document.addEventListener('DOMContentLoaded', () => {
    const {
      loadImageFromFile,
      revokeTrackedUrl,
      getBaseName,
      getFileExtension,
      mimeToExt,
      buildOutputFilename,
      canvasToBlob,
      downloadBlob,
      clamp
    } = PixShrink.utils;
    const { toast, setDirty } = PixShrink.ui;
    const { createDropzone } = PixShrink.dropzone;
    const { ASPECT_PRESETS, createRotatedBaseCanvas, extractCroppedCanvas } = PixShrink.imageCropper;
    const t = (key, vars, fallback) =>
      PixShrink.i18n && typeof PixShrink.i18n.t === 'function'
        ? PixShrink.i18n.t(key, vars)
        : fallback != null
          ? fallback
          : key;

    const dropzoneEl = document.getElementById('cropDropzone');
    const fileInputEl = document.getElementById('cropFileInput');
    const workspaceEl = document.getElementById('cropWorkspace');

    const cropRatioChips = document.getElementById('cropRatioChips');
    const customRatioInputs = document.getElementById('customRatioInputs');
    const customRatioW = document.getElementById('customRatioW');
    const customRatioH = document.getElementById('customRatioH');

    const cropPxWidth = document.getElementById('cropPxWidth');
    const cropPxHeight = document.getElementById('cropPxHeight');
    const cropZoomSlider = document.getElementById('cropZoomSlider');
    const cropZoomLabel = document.getElementById('cropZoomLabel');
    const btnCropZoomOut = document.getElementById('btnCropZoomOut');
    const btnCropZoomIn = document.getElementById('btnCropZoomIn');

    const cropRotSlider = document.getElementById('cropRotSlider');
    const cropRotLabel = document.getElementById('cropRotLabel');
    const btnCropRotCCW = document.getElementById('btnCropRotCCW');
    const btnCropRotCW = document.getElementById('btnCropRotCW');
    const btnResetCrop = document.getElementById('btnResetCrop');

    const cropOutputName = document.getElementById('cropOutputName');
    const cropOutputFormat = document.getElementById('cropOutputFormat');
    const btnDownloadCrop = document.getElementById('btnDownloadCrop');
    const btnCropReplace = document.getElementById('btnCropReplace');

    const cropDimsBadge = document.getElementById('cropDimsBadge');
    const interactiveCanvas = document.getElementById('cropInteractiveCanvas');
    const resultCanvas = document.getElementById('cropResultCanvas');

    let currentImg = null;
    let currentUrl = null;
    let currentFile = null;
    let currentOrigDims = null;
    let baseCanvas = null;
    let activePreset = 'free';
    let rotation = 0;
    let zoom = 1;
    let crop = { x: 0, y: 0, w: 100, h: 100 };

    // Populate ratio chips
    function renderRatioChips() {
      cropRatioChips.innerHTML = '';
      ASPECT_PRESETS.forEach((p) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `chip ${p.id === activePreset ? 'active' : ''}`;
        btn.dataset.ratioId = p.id;
        btn.textContent = t(`crop.ratio.${p.id}`, null, p.label);
        cropRatioChips.appendChild(btn);
      });
    }
    renderRatioChips();

    function getActiveRatio() {
      if (activePreset === 'custom') {
        const rw = Math.max(1, Number(customRatioW.value) || 1);
        const rh = Math.max(1, Number(customRatioH.value) || 1);
        return rw / rh;
      }
      const p = ASPECT_PRESETS.find((x) => x.id === activePreset);
      return p ? p.ratio : null;
    }

    function rebuildBaseCanvas(resetCropBox = false) {
      if (!currentImg) return;
      baseCanvas = createRotatedBaseCanvas(currentImg, rotation, zoom);
      if (resetCropBox) {
        initCropBox();
      } else {
        // Clamp existing crop box inside new baseCanvas
        crop.w = clamp(crop.w, 20, baseCanvas.width);
        crop.h = clamp(crop.h, 20, baseCanvas.height);
        crop.x = clamp(crop.x, 0, baseCanvas.width - crop.w);
        crop.y = clamp(crop.y, 0, baseCanvas.height - crop.h);
      }
      renderStage();
    }

    function initCropBox() {
      if (!baseCanvas) return;
      const ratio = getActiveRatio();
      const padW = baseCanvas.width * 0.8;
      const padH = baseCanvas.height * 0.8;
      let w = padW;
      let h = padH;

      if (ratio) {
        if (w / h > ratio) {
          w = h * ratio;
        } else {
          h = w / ratio;
        }
      }
      crop = {
        x: Math.round((baseCanvas.width - w) / 2),
        y: Math.round((baseCanvas.height - h) / 2),
        w: Math.round(w),
        h: Math.round(h)
      };
    }

    function applyAspectToCurrentCrop() {
      if (!baseCanvas) return;
      const ratio = getActiveRatio();
      if (!ratio) {
        renderStage();
        return;
      }
      const cx = crop.x + crop.w / 2;
      const cy = crop.y + crop.h / 2;
      let w = crop.w;
      let h = w / ratio;
      if (h > baseCanvas.height) {
        h = baseCanvas.height * 0.85;
        w = h * ratio;
      }
      if (w > baseCanvas.width) {
        w = baseCanvas.width * 0.85;
        h = w / ratio;
      }
      crop.w = Math.max(20, Math.round(w));
      crop.h = Math.max(20, Math.round(h));
      crop.x = clamp(Math.round(cx - crop.w / 2), 0, baseCanvas.width - crop.w);
      crop.y = clamp(Math.round(cy - crop.h / 2), 0, baseCanvas.height - crop.h);
      renderStage();
    }

    function renderStage() {
      if (!baseCanvas) return;
      interactiveCanvas.width = baseCanvas.width;
      interactiveCanvas.height = baseCanvas.height;
      const ctx = interactiveCanvas.getContext('2d');
      ctx.drawImage(baseCanvas, 0, 0);

      // Darken outside crop
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.beginPath();
      ctx.rect(0, 0, baseCanvas.width, baseCanvas.height);
      ctx.rect(crop.x, crop.y, crop.w, crop.h);
      ctx.fill('evenodd');

      // Crop border
      const lw = Math.max(2, Math.round(baseCanvas.width * 0.003));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = lw;
      ctx.strokeRect(crop.x, crop.y, crop.w, crop.h);

      // Rule of thirds
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = Math.max(1, lw * 0.5);
      for (let i = 1; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(crop.x + (crop.w * i) / 3, crop.y);
        ctx.lineTo(crop.x + (crop.w * i) / 3, crop.y + crop.h);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(crop.x, crop.y + (crop.h * i) / 3);
        ctx.lineTo(crop.x + crop.w, crop.y + (crop.h * i) / 3);
        ctx.stroke();
      }

      // 8 Handles
      const hs = Math.max(10, Math.round(Math.min(baseCanvas.width, baseCanvas.height) * 0.02));
      const pts = getHandlePoints();
      ctx.fillStyle = '#4f46e5';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, lw * 0.7);
      Object.values(pts).forEach(([hx, hy]) => {
        ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
        ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
      });
      ctx.restore();

      // Update pixel controls & live result preview
      cropPxWidth.value = Math.round(crop.w);
      cropPxHeight.value = Math.round(crop.h);
      cropDimsBadge.textContent = t(
        'crop.selectionBadge',
        { w: Math.round(crop.w), h: Math.round(crop.h) },
        `Selection: ${Math.round(crop.w)} × ${Math.round(crop.h)} px`
      );

      const out = extractCroppedCanvas(baseCanvas, crop);
      resultCanvas.width = out.width;
      resultCanvas.height = out.height;
      resultCanvas.getContext('2d').drawImage(out, 0, 0);
    }

    function getHandlePoints() {
      const { x, y, w, h } = crop;
      return {
        nw: [x, y],
        n: [x + w / 2, y],
        ne: [x + w, y],
        e: [x + w, y + h / 2],
        se: [x + w, y + h],
        s: [x + w / 2, y + h],
        sw: [x, y + h],
        w: [x, y + h / 2]
      };
    }

    function canvasCoordsFromPointer(e) {
      const rect = interactiveCanvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * interactiveCanvas.width,
        y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * interactiveCanvas.height
      };
    }

    let dragMode = null; // 'move' | 'nw'|'n'|'ne'|'e'|'se'|'s'|'sw'|'w'
    let dragStart = null;
    let startCrop = null;

    function hitTestHandle(px, py) {
      const rect = interactiveCanvas.getBoundingClientRect();
      const hitRadius = (16 / Math.max(1, rect.width)) * interactiveCanvas.width;
      const pts = getHandlePoints();
      for (const [key, [hx, hy]] of Object.entries(pts)) {
        if (Math.hypot(px - hx, py - hy) <= hitRadius) return key;
      }
      if (px >= crop.x && px <= crop.x + crop.w && py >= crop.y && py <= crop.y + crop.h) {
        return 'move';
      }
      return null;
    }

    interactiveCanvas.addEventListener('pointerdown', (e) => {
      if (!baseCanvas) return;
      const pt = canvasCoordsFromPointer(e);
      const hit = hitTestHandle(pt.x, pt.y);
      if (!hit) return;
      dragMode = hit;
      dragStart = pt;
      startCrop = { ...crop };
      interactiveCanvas.setPointerCapture(e.pointerId);
    });

    interactiveCanvas.addEventListener('pointermove', (e) => {
      if (!baseCanvas) return;
      const pt = canvasCoordsFromPointer(e);

      if (!dragMode) {
        const hover = hitTestHandle(pt.x, pt.y);
        const cursorMap = {
          move: 'move',
          nw: 'nwse-resize',
          se: 'nwse-resize',
          ne: 'nesw-resize',
          sw: 'nesw-resize',
          n: 'ns-resize',
          s: 'ns-resize',
          e: 'ew-resize',
          w: 'ew-resize'
        };
        interactiveCanvas.style.cursor = cursorMap[hover] || 'default';
        return;
      }

      const dx = pt.x - dragStart.x;
      const dy = pt.y - dragStart.y;
      const ratio = getActiveRatio();
      const minSz = 24;

      if (dragMode === 'move') {
        crop.x = clamp(startCrop.x + dx, 0, baseCanvas.width - startCrop.w);
        crop.y = clamp(startCrop.y + dy, 0, baseCanvas.height - startCrop.h);
        renderStage();
        return;
      }

      let { x, y, w, h } = startCrop;
      if (dragMode.includes('e')) w = clamp(startCrop.w + dx, minSz, baseCanvas.width - startCrop.x);
      if (dragMode.includes('s')) h = clamp(startCrop.h + dy, minSz, baseCanvas.height - startCrop.y);
      if (dragMode.includes('w')) {
        const newX = clamp(startCrop.x + dx, 0, startCrop.x + startCrop.w - minSz);
        w = startCrop.x + startCrop.w - newX;
        x = newX;
      }
      if (dragMode.includes('n')) {
        const newY = clamp(startCrop.y + dy, 0, startCrop.y + startCrop.h - minSz);
        h = startCrop.y + startCrop.h - newY;
        y = newY;
      }

      if (ratio) {
        if (dragMode === 'n' || dragMode === 's') {
          w = h * ratio;
        } else {
          h = w / ratio;
        }
        if (x + w > baseCanvas.width) {
          w = baseCanvas.width - x;
          h = w / ratio;
        }
        if (y + h > baseCanvas.height) {
          h = baseCanvas.height - y;
          w = h * ratio;
        }
      }

      crop = {
        x: Math.round(clamp(x, 0, baseCanvas.width - minSz)),
        y: Math.round(clamp(y, 0, baseCanvas.height - minSz)),
        w: Math.round(clamp(w, minSz, baseCanvas.width - x)),
        h: Math.round(clamp(h, minSz, baseCanvas.height - y))
      };
      renderStage();
    });

    global.addEventListener('pointerup', () => {
      dragMode = null;
    });

    // Dropzone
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
          rotation = 0;
          zoom = 1;
          cropZoomSlider.value = 100;
          cropZoomLabel.textContent = '100%';
          cropRotSlider.value = 0;
          cropRotLabel.textContent = '0°';
          cropOutputName.value = getBaseName(files[0].name) + '-cropped';

          setDirty(true);
          dropzoneEl.classList.add('hidden');
          workspaceEl.classList.remove('hidden');
          rebuildBaseCanvas(true);
          toast.success(
            t('crop.toastReadyTitle', null, 'Image ready'),
            t('crop.toastReadyMsg', null, 'Drag corners or edges to crop.')
          );
        } catch (err) {
          toast.error(t('common.uploadError', null, 'Upload error'), err.message);
        }
      }
    });

    btnCropReplace.addEventListener('click', () => dz && dz.openPicker());

    cropRatioChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      activePreset = chip.dataset.ratioId;
      cropRatioChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      customRatioInputs.classList.toggle('hidden', activePreset !== 'custom');
      applyAspectToCurrentCrop();
    });

    [customRatioW, customRatioH].forEach((inp) => {
      inp.addEventListener('input', () => {
        if (activePreset === 'custom') applyAspectToCurrentCrop();
      });
    });

    cropPxWidth.addEventListener('input', () => {
      if (!baseCanvas) return;
      const w = clamp(Number(cropPxWidth.value) || 24, 24, baseCanvas.width - crop.x);
      crop.w = w;
      const r = getActiveRatio();
      if (r) crop.h = clamp(Math.round(w / r), 24, baseCanvas.height - crop.y);
      renderStage();
    });

    cropPxHeight.addEventListener('input', () => {
      if (!baseCanvas) return;
      const h = clamp(Number(cropPxHeight.value) || 24, 24, baseCanvas.height - crop.y);
      crop.h = h;
      const r = getActiveRatio();
      if (r) crop.w = clamp(Math.round(h * r), 24, baseCanvas.width - crop.x);
      renderStage();
    });

    function setZoomPct(pct) {
      const c = clamp(pct, 50, 250);
      zoom = c / 100;
      cropZoomSlider.value = c;
      cropZoomLabel.textContent = `${c}%`;
      rebuildBaseCanvas(false);
    }

    cropZoomSlider.addEventListener('input', () => setZoomPct(Number(cropZoomSlider.value)));
    btnCropZoomOut.addEventListener('click', () => setZoomPct(Number(cropZoomSlider.value) - 10));
    btnCropZoomIn.addEventListener('click', () => setZoomPct(Number(cropZoomSlider.value) + 10));

    cropRotSlider.addEventListener('input', () => {
      rotation = Number(cropRotSlider.value);
      cropRotLabel.textContent = `${rotation}°`;
      rebuildBaseCanvas(false);
    });
    btnCropRotCCW.addEventListener('click', () => {
      rotation = ((rotation - 90 + 180) % 360) - 180;
      cropRotSlider.value = rotation;
      cropRotLabel.textContent = `${rotation}°`;
      rebuildBaseCanvas(true);
    });
    btnCropRotCW.addEventListener('click', () => {
      rotation = ((rotation + 90 + 180) % 360) - 180;
      cropRotSlider.value = rotation;
      cropRotLabel.textContent = `${rotation}°`;
      rebuildBaseCanvas(true);
    });

    btnResetCrop.addEventListener('click', () => {
      rotation = 0;
      zoom = 1;
      activePreset = 'free';
      cropZoomSlider.value = 100;
      cropZoomLabel.textContent = '100%';
      cropRotSlider.value = 0;
      cropRotLabel.textContent = '0°';
      cropRatioChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.ratioId === 'free'));
      customRatioInputs.classList.add('hidden');
      rebuildBaseCanvas(true);
    });

    btnDownloadCrop.addEventListener('click', async () => {
      if (!baseCanvas) return;
      const mime = cropOutputFormat.value;
      const outName = buildOutputFilename(cropOutputName.value, mime, '');
      const normExt = (e) => (String(e || '').toLowerCase() === 'jpeg' ? 'jpg' : String(e || '').toLowerCase());
      const inExt = currentFile ? getFileExtension(currentFile.name) : '';
      const outExt = mimeToExt(mime);
      const categories = ['cropping'];
      if (inExt && normExt(inExt) !== normExt(outExt)) categories.push('conversion');
      const preset = ASPECT_PRESETS.find((p) => p.id === activePreset);
      const ratioLabel =
        activePreset === 'custom'
          ? `Custom ${customRatioW.value || 1}:${customRatioH.value || 1}`
          : preset
            ? preset.label
            : 'Free';
      const detailParts = [`${ratioLabel} crop`];
      if (Number(rotation)) detailParts.push(`Rotated ${rotation}°`);
      if (Number(zoom) !== 1) detailParts.push(`Zoom ${Math.round(zoom * 100)}%`);
      let out = null;
      try {
        out = extractCroppedCanvas(baseCanvas, crop);
      } catch (_) {
        out = null;
      }
      const baseEntry = {
        kind: 'photo',
        toolId: 'cropper',
        categories,
        fileName: outName,
        originalName: currentFile ? currentFile.name : '',
        originalSize: currentFile ? currentFile.size : null,
        originalFormat: inExt || (currentFile ? (currentFile.type || '').split('/').pop() : ''),
        outputFormat: outExt,
        originalDims: currentOrigDims,
        finalDims: out ? { w: out.width, h: out.height } : null,
        details: detailParts.join(' • ')
      };
      try {
        if (!out) out = extractCroppedCanvas(baseCanvas, crop);
        const blob = await canvasToBlob(out, mime, 0.92);
        baseEntry.finalDims = { w: out.width, h: out.height };
        downloadBlob(blob, outName);
        toast.success(t('crop.toastSavedTitle', null, 'Cropped image saved'), `${out.width}×${out.height} px`);
        try {
          if (PixShrink.history) PixShrink.history.log({ ...baseEntry, finalSize: blob.size }, blob);
        } catch (_) {}
      } catch (err) {
        toast.error(t('crop.toastErrTitle', null, 'Crop failed'), err.message);
        try {
          if (PixShrink.history) {
            PixShrink.history.logFailed({ ...baseEntry, details: `${detailParts.join(' • ')} • ${err.message}` });
          }
        } catch (_) {}
      }
    });

    if (PixShrink.i18n && typeof PixShrink.i18n.subscribe === 'function') {
      PixShrink.i18n.subscribe(() => {
        renderRatioChips();
        if (baseCanvas) {
          cropDimsBadge.textContent = t(
            'crop.selectionBadge',
            { w: Math.round(crop.w), h: Math.round(crop.h) },
            `Selection: ${Math.round(crop.w)} × ${Math.round(crop.h)} px`
          );
        }
      });
    }
  });
})(window);
