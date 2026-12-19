/* ==========================================================================
   PixShrink Image Editor Page Controller
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  document.addEventListener('DOMContentLoaded', () => {
    const {
      uid,
      loadImageFromFile,
      loadImageFromUrl,
      revokeTrackedUrl,
      getBaseName,
      getFileExtension,
      mimeToExt,
      buildOutputFilename,
      canvasToBlob,
      downloadBlob,
      clamp
    } = PixShrink.utils;
    const { toast, confirmDialog, setDirty } = PixShrink.ui;
    const { createDropzone } = PixShrink.dropzone;
    const { createDefaultEditorState, renderEditedCanvas } = PixShrink.imageEditor;
    const t = (key, vars, fallback) =>
      PixShrink.i18n && typeof PixShrink.i18n.t === 'function'
        ? PixShrink.i18n.t(key, vars)
        : fallback != null
          ? fallback
          : key;

    const dropzoneEl = document.getElementById('edDropzone');
    const fileInputEl = document.getElementById('edFileInput');
    const workspaceEl = document.getElementById('edWorkspace');
    const previewCanvas = document.getElementById('edPreviewCanvas');

    const edRotCCW = document.getElementById('edRotCCW');
    const edRotCW = document.getElementById('edRotCW');
    const edFlipH = document.getElementById('edFlipH');
    const edFlipV = document.getElementById('edFlipV');
    const edBorderThickness = document.getElementById('edBorderThickness');
    const edBorderLabel = document.getElementById('edBorderLabel');
    const edBorderStyle = document.getElementById('edBorderStyle');
    const edBorderColor = document.getElementById('edBorderColor');

    const edTemplateSelect = document.getElementById('edTemplateSelect');
    const edTemplateControls = document.getElementById('edTemplateControls');
    const edTplNameGroup = document.getElementById('edTplNameGroup');
    const edTplName = document.getElementById('edTplName');
    const edTplDateGroup = document.getElementById('edTplDateGroup');
    const edTplDate = document.getElementById('edTplDate');
    const edTplSigGroup = document.getElementById('edTplSigGroup');
    const edSigCanvas = document.getElementById('edSigCanvas');
    const edSigClear = document.getElementById('edSigClear');
    const edSigUpload = document.getElementById('edSigUpload');
    const edSigUploadBtn = document.getElementById('edSigUploadBtn');
    const edTplPhotoPos = document.getElementById('edTplPhotoPos');
    const edTplFontStyle = document.getElementById('edTplFontStyle');
    const edTplFontSize = document.getElementById('edTplFontSize');
    const edTplFontLabel = document.getElementById('edTplFontLabel');
    const edTplTextColor = document.getElementById('edTplTextColor');
    const edBgColor = document.getElementById('edBgColor');

    const edOverlayInput = document.getElementById('edOverlayInput');
    const edAddTextBtn = document.getElementById('edAddTextBtn');
    const edAddNameBtn = document.getElementById('edAddNameBtn');
    const edAddDateBtn = document.getElementById('edAddDateBtn');
    const edOverlayPos = document.getElementById('edOverlayPos');
    const edOverlayAlign = document.getElementById('edOverlayAlign');
    const edOverlaySize = document.getElementById('edOverlaySize');
    const edOverlaySizeLabel = document.getElementById('edOverlaySizeLabel');
    const edOverlayBold = document.getElementById('edOverlayBold');
    const edOverlayItalic = document.getElementById('edOverlayItalic');
    const edOverlayColor = document.getElementById('edOverlayColor');
    const edOverlayList = document.getElementById('edOverlayList');

    const edOutputName = document.getElementById('edOutputName');
    const edOutputFormat = document.getElementById('edOutputFormat');
    const edDownloadBtn = document.getElementById('edDownloadBtn');

    const edUndoBtn = document.getElementById('edUndoBtn');
    const edRedoBtn = document.getElementById('edRedoBtn');
    const edResetBtn = document.getElementById('edResetBtn');
    const edReplaceBtn = document.getElementById('edReplaceBtn');
    const edRemoveBtn = document.getElementById('edRemoveBtn');

    let currentImg = null;
    let currentUrl = null;
    let currentFile = null;
    let currentOrigDims = null;
    let signatureImg = null;
    let state = createDefaultEditorState();
    let undoStack = [];
    let redoStack = [];
    let overlayBold = false;
    let overlayItalic = false;

    function cloneState(s) {
      return JSON.parse(JSON.stringify(s));
    }

    function pushHistory() {
      undoStack.push(cloneState(state));
      if (undoStack.length > 40) undoStack.shift();
      redoStack = [];
      updateUndoRedoButtons();
    }

    function updateUndoRedoButtons() {
      edUndoBtn.disabled = undoStack.length === 0;
      edRedoBtn.disabled = redoStack.length === 0;
    }

    function syncControlsToState() {
      edBorderThickness.value = state.borderThickness;
      edBorderLabel.textContent = `${state.borderThickness} px`;
      edBorderStyle.value = state.borderStyle;
      edBorderColor.value = state.borderColor;

      edTemplateSelect.value = state.template;
      const showTpl = state.template !== 'none';
      edTemplateControls.classList.toggle('hidden', !showTpl);
      edTplNameGroup.classList.toggle(
        'hidden',
        !(state.template === 'photo-name' || state.template === 'photo-name-date')
      );
      edTplDateGroup.classList.toggle(
        'hidden',
        !(
          state.template === 'photo-date' ||
          state.template === 'photo-name-date' ||
          state.template === 'photo-signature-date'
        )
      );
      edTplSigGroup.classList.toggle(
        'hidden',
        !(state.template === 'photo-signature' || state.template === 'photo-signature-date')
      );

      edTplName.value = state.templateName;
      edTplDate.value = state.templateDate;
      edTplPhotoPos.value = state.templatePhotoPos;
      edTplFontStyle.value = state.templateFontStyle;
      edTplFontSize.value = state.templateFontSize;
      edTplFontLabel.textContent = `${state.templateFontSize} px`;
      edTplTextColor.value = state.templateTextColor;
      edBgColor.value = state.bgColor;

      renderOverlayList();
    }

    function renderOverlayList() {
      edOverlayList.innerHTML = '';
      state.overlays.forEach((ov) => {
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.alignItems = 'center';
        row.style.justifyContent = 'space-between';
        row.style.gap = '8px';
        row.style.padding = '6px 10px';
        row.style.borderRadius = '8px';
        row.style.background = 'var(--color-surface-alt)';
        row.style.fontSize = '0.8rem';

        const txt = document.createElement('span');
        txt.style.overflow = 'hidden';
        txt.style.textOverflow = 'ellipsis';
        txt.style.whiteSpace = 'nowrap';
        const kindLabel = t(`edit.kind.${ov.kind}`, null, ov.kind);
        txt.textContent = `[${kindLabel}] ${ov.text}`;

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn-danger btn-sm';
        del.textContent = '×';
        del.addEventListener('click', () => {
          pushHistory();
          state.overlays = state.overlays.filter((x) => x.id !== ov.id);
          renderOverlayList();
          renderPreview();
        });

        row.appendChild(txt);
        row.appendChild(del);
        edOverlayList.appendChild(row);
      });
    }

    function renderPreview() {
      if (!currentImg) return;
      const out = renderEditedCanvas(currentImg, state, signatureImg);
      previewCanvas.width = out.width;
      previewCanvas.height = out.height;
      previewCanvas.getContext('2d').drawImage(out, 0, 0);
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
          state = createDefaultEditorState();
          undoStack = [];
          redoStack = [];
          edOutputName.value = getBaseName(files[0].name) + '-edited';

          setDirty(true);
          dropzoneEl.classList.add('hidden');
          workspaceEl.classList.remove('hidden');
          syncControlsToState();
          updateUndoRedoButtons();
          renderPreview();
          toast.success(
            t('edit.toastLoadedTitle', null, 'Image loaded'),
            t('edit.toastLoadedMsg', null, 'Ready for editing.')
          );
        } catch (err) {
          toast.error(t('common.uploadError', null, 'Upload error'), err.message);
        }
      }
    });

    edReplaceBtn.addEventListener('click', () => dz && dz.openPicker());

    edRemoveBtn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: t('edit.removeConfirmTitle', null, 'Remove image?'),
        message: t('edit.removeConfirmMsg', null, 'Clear the current image and edits from the editor?'),
        confirmText: t('common.remove', null, 'Remove'),
        danger: true
      });
      if (!ok) return;
      if (currentUrl) revokeTrackedUrl(currentUrl);
      currentImg = null;
      currentUrl = null;
      currentFile = null;
      currentOrigDims = null;
      setDirty(false);
      workspaceEl.classList.add('hidden');
      dropzoneEl.classList.remove('hidden');
    });

    // Transform & Borders
    edRotCCW.addEventListener('click', () => {
      pushHistory();
      state.rotation = (state.rotation + 270) % 360;
      renderPreview();
    });
    edRotCW.addEventListener('click', () => {
      pushHistory();
      state.rotation = (state.rotation + 90) % 360;
      renderPreview();
    });
    edFlipH.addEventListener('click', () => {
      pushHistory();
      state.flipH = !state.flipH;
      renderPreview();
    });
    edFlipV.addEventListener('click', () => {
      pushHistory();
      state.flipV = !state.flipV;
      renderPreview();
    });

    edBorderThickness.addEventListener('change', () => pushHistory());
    edBorderThickness.addEventListener('input', () => {
      state.borderThickness = Number(edBorderThickness.value);
      edBorderLabel.textContent = `${state.borderThickness} px`;
      renderPreview();
    });
    edBorderStyle.addEventListener('change', () => {
      pushHistory();
      state.borderStyle = edBorderStyle.value;
      renderPreview();
    });
    edBorderColor.addEventListener('input', () => {
      state.borderColor = edBorderColor.value;
      renderPreview();
    });

    // Templates
    edTemplateSelect.addEventListener('change', () => {
      pushHistory();
      state.template = edTemplateSelect.value;
      syncControlsToState();
      renderPreview();
    });
    edTplName.addEventListener('input', () => {
      state.templateName = edTplName.value;
      renderPreview();
    });
    edTplDate.addEventListener('change', () => {
      pushHistory();
      state.templateDate = edTplDate.value;
      renderPreview();
    });
    edTplPhotoPos.addEventListener('change', () => {
      pushHistory();
      state.templatePhotoPos = edTplPhotoPos.value;
      renderPreview();
    });
    edTplFontStyle.addEventListener('change', () => {
      pushHistory();
      state.templateFontStyle = edTplFontStyle.value;
      renderPreview();
    });
    edTplFontSize.addEventListener('input', () => {
      state.templateFontSize = Number(edTplFontSize.value);
      edTplFontLabel.textContent = `${state.templateFontSize} px`;
      renderPreview();
    });
    edTplTextColor.addEventListener('input', () => {
      state.templateTextColor = edTplTextColor.value;
      renderPreview();
    });
    edBgColor.addEventListener('input', () => {
      state.bgColor = edBgColor.value;
      renderPreview();
    });

    // Signature Pad
    const sigCtx = edSigCanvas.getContext('2d');
    sigCtx.lineWidth = 2.6;
    sigCtx.lineCap = 'round';
    sigCtx.strokeStyle = '#0f172a';
    let sigDrawing = false;

    function getSigPos(e) {
      const r = edSigCanvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / Math.max(1, r.width)) * edSigCanvas.width,
        y: ((e.clientY - r.top) / Math.max(1, r.height)) * edSigCanvas.height
      };
    }

    edSigCanvas.addEventListener('pointerdown', (e) => {
      sigDrawing = true;
      const p = getSigPos(e);
      sigCtx.beginPath();
      sigCtx.moveTo(p.x, p.y);
      edSigCanvas.setPointerCapture(e.pointerId);
    });
    edSigCanvas.addEventListener('pointermove', (e) => {
      if (!sigDrawing) return;
      const p = getSigPos(e);
      sigCtx.lineTo(p.x, p.y);
      sigCtx.stroke();
    });
    global.addEventListener('pointerup', async () => {
      if (!sigDrawing) return;
      sigDrawing = false;
      signatureImg = await loadImageFromUrl(edSigCanvas.toDataURL('image/png'));
      renderPreview();
    });

    edSigClear.addEventListener('click', () => {
      sigCtx.clearRect(0, 0, edSigCanvas.width, edSigCanvas.height);
      signatureImg = null;
      renderPreview();
    });

    edSigUploadBtn.addEventListener('click', () => edSigUpload.click());
    edSigUpload.addEventListener('change', async () => {
      const f = edSigUpload.files && edSigUpload.files[0];
      if (!f) return;
      try {
        const loaded = await loadImageFromFile(f);
        signatureImg = loaded.img;
        sigCtx.clearRect(0, 0, edSigCanvas.width, edSigCanvas.height);
        sigCtx.drawImage(loaded.img, 0, 0, edSigCanvas.width, edSigCanvas.height);
        renderPreview();
        toast.success(t('edit.toastSigLoaded', null, 'Signature loaded'), f.name);
      } catch (err) {
        toast.error(t('edit.toastSigErr', null, 'Invalid signature'), err.message);
      }
      edSigUpload.value = '';
    });

    // Freeform Overlays
    function addOverlay(kind, defaultText) {
      const raw = edOverlayInput.value.trim() || defaultText;
      if (!raw) {
        toast.warning(
          t('edit.toastEnterTextTitle', null, 'Enter text first'),
          t('edit.toastEnterTextMsg', null, 'Type text or a name into the overlay field.')
        );
        return;
      }
      pushHistory();
      const [xp, yp] = edOverlayPos.value.split(',').map(Number);
      state.overlays.push({
        id: uid('ov'),
        kind,
        text: raw,
        xPct: xp,
        yPct: yp,
        fontSize: Number(edOverlaySize.value) || 34,
        color: edOverlayColor.value,
        bold: overlayBold,
        italic: overlayItalic,
        align: edOverlayAlign.value,
        fontFamily: 'sans'
      });
      renderOverlayList();
      renderPreview();
    }

    edAddTextBtn.addEventListener('click', () => addOverlay('text', ''));
    edAddNameBtn.addEventListener('click', () => addOverlay('name', 'Alex Morgan'));
    edAddDateBtn.addEventListener('click', () =>
      addOverlay('date', new Date().toISOString().slice(0, 10))
    );

    edOverlaySize.addEventListener('input', () => {
      edOverlaySizeLabel.textContent = `${edOverlaySize.value} px`;
    });
    edOverlayBold.addEventListener('click', () => {
      overlayBold = !overlayBold;
      edOverlayBold.classList.toggle('active', overlayBold);
    });
    edOverlayItalic.addEventListener('click', () => {
      overlayItalic = !overlayItalic;
      edOverlayItalic.classList.toggle('active', overlayItalic);
    });

    // Drag latest overlay on canvas
    let draggingOverlay = false;
    previewCanvas.addEventListener('pointerdown', (e) => {
      if (!state.overlays.length) return;
      draggingOverlay = true;
      pushHistory();
      previewCanvas.setPointerCapture(e.pointerId);
    });
    previewCanvas.addEventListener('pointermove', (e) => {
      if (!draggingOverlay || !state.overlays.length) return;
      const rect = previewCanvas.getBoundingClientRect();
      const xp = clamp(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100, 5, 95);
      const yp = clamp(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100, 5, 95);
      const last = state.overlays[state.overlays.length - 1];
      last.xPct = Math.round(xp);
      last.yPct = Math.round(yp);
      renderPreview();
    });
    global.addEventListener('pointerup', () => {
      draggingOverlay = false;
    });

    // Undo / Redo / Reset
    edUndoBtn.addEventListener('click', () => {
      if (!undoStack.length) return;
      redoStack.push(cloneState(state));
      state = undoStack.pop();
      syncControlsToState();
      updateUndoRedoButtons();
      renderPreview();
    });

    edRedoBtn.addEventListener('click', () => {
      if (!redoStack.length) return;
      undoStack.push(cloneState(state));
      state = redoStack.pop();
      syncControlsToState();
      updateUndoRedoButtons();
      renderPreview();
    });

    edResetBtn.addEventListener('click', () => {
      pushHistory();
      state = createDefaultEditorState();
      signatureImg = null;
      sigCtx.clearRect(0, 0, edSigCanvas.width, edSigCanvas.height);
      syncControlsToState();
      renderPreview();
      toast.info(
        t('edit.toastResetTitle', null, 'Editor reset'),
        t('edit.toastResetMsg', null, 'Restored original image.')
      );
    });

    edDownloadBtn.addEventListener('click', async () => {
      if (!currentImg) return;
      const mime = edOutputFormat.value;
      const outName = buildOutputFilename(edOutputName.value, mime, '');
      const normExt = (e) => (String(e || '').toLowerCase() === 'jpeg' ? 'jpg' : String(e || '').toLowerCase());
      const inExt = currentFile ? getFileExtension(currentFile.name) : '';
      const outExt = mimeToExt(mime);
      const categories = ['editing'];
      if (inExt && normExt(inExt) !== normExt(outExt)) categories.push('conversion');
      const detailParts = [];
      if (Number(state.rotation)) detailParts.push(`Rotated ${state.rotation}°`);
      if (state.flipH || state.flipV) detailParts.push('Flipped');
      if (Number(state.borderThickness) > 0) {
        detailParts.push(`${state.borderStyle} border ${state.borderThickness}px`);
      }
      if (state.template && state.template !== 'none') detailParts.push(`Template: ${state.template}`);
      if (state.overlays && state.overlays.length) {
        detailParts.push(`${state.overlays.length} overlay${state.overlays.length === 1 ? '' : 's'}`);
      }
      let out = null;
      try {
        out = renderEditedCanvas(currentImg, state, signatureImg);
      } catch (_) {
        out = null;
      }
      const baseEntry = {
        kind: 'photo',
        toolId: 'editor',
        categories,
        fileName: outName,
        originalName: currentFile ? currentFile.name : '',
        originalSize: currentFile ? currentFile.size : null,
        originalFormat: inExt || (currentFile ? (currentFile.type || '').split('/').pop() : ''),
        outputFormat: outExt,
        originalDims: currentOrigDims,
        finalDims: out ? { w: out.width, h: out.height } : null,
        details: detailParts.length ? detailParts.join(' • ') : 'Edited image'
      };
      try {
        if (!out) out = renderEditedCanvas(currentImg, state, signatureImg);
        const blob = await canvasToBlob(out, mime, 0.94);
        baseEntry.finalDims = { w: out.width, h: out.height };
        downloadBlob(blob, outName);
        toast.success(t('edit.toastSavedTitle', null, 'Edited image saved'), `${out.width}×${out.height} px`);
        try {
          if (PixShrink.history) PixShrink.history.log({ ...baseEntry, finalSize: blob.size }, blob);
        } catch (_) {}
      } catch (err) {
        toast.error(t('edit.toastErrTitle', null, 'Edit export failed'), err.message);
        try {
          if (PixShrink.history) {
            PixShrink.history.logFailed({ ...baseEntry, details: `${baseEntry.details} • ${err.message}` });
          }
        } catch (_) {}
      }
    });

    if (PixShrink.i18n && typeof PixShrink.i18n.subscribe === 'function') {
      PixShrink.i18n.subscribe(() => {
        renderOverlayList();
      });
    }
  });
})(window);
