/* ==========================================================================
   PixShrink PDF Editor, Compressor, Merger & Splitter Page Controller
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
      sanitizeFilename,
      downloadBlob,
      downloadAsZip,
      loadImageFromFile,
      loadImageFromUrl,
      clamp
    } = PixShrink.utils;
    const { toast, confirmDialog, setDirty } = PixShrink.ui;
    const { createDropzone } = PixShrink.dropzone;
    const { loadPdfDocument, renderPageToCanvas } = PixShrink.pdfRenderer;
    const {
      parsePageRanges,
      loadPdfSource,
      buildMergedBytesFromPages,
      splitPdfEveryN
    } = PixShrink.pdfManager;
    const {
      renderAnnotationsOverlay,
      hitTestAnnotations,
      moveAnnotation,
      bakeAnnotationsToPdfPage
    } = PixShrink.pdfEditor;
    const { PDF_COMPRESS_PRESETS, compressPdfBytes } = PixShrink.pdfCompressor;
    const t = (key, vars, fallback) =>
      PixShrink.i18n && typeof PixShrink.i18n.t === 'function'
        ? PixShrink.i18n.t(key, vars)
        : fallback != null
          ? fallback
          : key;

    // DOM refs
    const dropzoneEl = document.getElementById('pdfDropzone');
    const fileInputEl = document.getElementById('pdfFileInput');
    const workspaceEl = document.getElementById('pdfWorkspace');

    const pdfDocName = document.getElementById('pdfDocName');
    const pdfDocMeta = document.getElementById('pdfDocMeta');
    const pdfOutputName = document.getElementById('pdfOutputName');
    const pdfModeTabs = document.getElementById('pdfModeTabs');

    const btnPdfAddMore = document.getElementById('btnPdfAddMore');
    const btnPdfDownload = document.getElementById('btnPdfDownload');
    const btnPdfRemoveAll = document.getElementById('btnPdfRemoveAll');

    const pdfPageCountBadge = document.getElementById('pdfPageCountBadge');
    const btnSelectAllPages = document.getElementById('btnSelectAllPages');
    const btnSelectNonePages = document.getElementById('btnSelectNonePages');
    const btnRotateSelected = document.getElementById('btnRotateSelected');
    const btnExtractSelected = document.getElementById('btnExtractSelected');
    const btnDeleteSelected = document.getElementById('btnDeleteSelected');
    const pdfThumbList = document.getElementById('pdfThumbList');

    const pdfToolButtons = document.getElementById('pdfToolButtons');
    const btnPdfUndo = document.getElementById('btnPdfUndo');
    const btnPdfRedo = document.getElementById('btnPdfRedo');
    const btnDeleteAnn = document.getElementById('btnDeleteAnn');

    const btnPrevPage = document.getElementById('btnPrevPage');
    const btnNextPage = document.getElementById('btnNextPage');
    const pdfPageIndicator = document.getElementById('pdfPageIndicator');
    const pdfPreviewModeBadge = document.getElementById('pdfPreviewModeBadge');
    const btnExitCompPreview = document.getElementById('btnExitCompPreview');
    const btnPdfZoomOut = document.getElementById('btnPdfZoomOut');
    const btnPdfZoomIn = document.getElementById('btnPdfZoomIn');
    const pdfZoomLabel = document.getElementById('pdfZoomLabel');

    const pdfRenderCanvas = document.getElementById('pdfRenderCanvas');
    const pdfOverlayCanvas = document.getElementById('pdfOverlayCanvas');

    // Inspector mode panels
    const panelModeEdit = document.getElementById('panelModeEdit');
    const panelModeCompress = document.getElementById('panelModeCompress');
    const panelModeMerge = document.getElementById('panelModeMerge');
    const panelModeSplit = document.getElementById('panelModeSplit');

    // Edit tool properties
    const pdfToolHint = document.getElementById('pdfToolHint');
    const pdfTextPropGroup = document.getElementById('pdfTextPropGroup');
    const pdfAnnText = document.getElementById('pdfAnnText');
    const pdfAnnSize = document.getElementById('pdfAnnSize');
    const pdfAnnSizeLabel = document.getElementById('pdfAnnSizeLabel');
    const pdfAnnColor = document.getElementById('pdfAnnColor');
    const pdfSigPanel = document.getElementById('pdfSigPanel');
    const pdfSigPad = document.getElementById('pdfSigPad');
    const pdfSigClear = document.getElementById('pdfSigClear');
    const pdfImgPanel = document.getElementById('pdfImgPanel');
    const pdfStampInput = document.getElementById('pdfStampInput');
    const btnPickPdfStamp = document.getElementById('btnPickPdfStamp');
    const pdfStampStatus = document.getElementById('pdfStampStatus');

    // Page Settings
    const pdfPageSizeSelect = document.getElementById('pdfPageSizeSelect');
    const pdfCustomSizeRow = document.getElementById('pdfCustomSizeRow');
    const pdfCustomWmm = document.getElementById('pdfCustomWmm');
    const pdfCustomHmm = document.getElementById('pdfCustomHmm');
    const pdfOrientationSelect = document.getElementById('pdfOrientationSelect');
    const btnApplyPageSettings = document.getElementById('btnApplyPageSettings');
    const btnApplyAllPageSettings = document.getElementById('btnApplyAllPageSettings');

    // Compress controls
    const pdfCompressPresets = document.getElementById('pdfCompressPresets');
    const pdfCompPresetDesc = document.getElementById('pdfCompPresetDesc');
    const btnRunPdfCompress = document.getElementById('btnRunPdfCompress');
    const pdfCompProgressWrap = document.getElementById('pdfCompProgressWrap');
    const pdfCompProgressText = document.getElementById('pdfCompProgressText');
    const pdfCompProgressPct = document.getElementById('pdfCompProgressPct');
    const pdfCompProgressBar = document.getElementById('pdfCompProgressBar');
    const pdfCompResultSection = document.getElementById('pdfCompResultSection');
    const pdfCompOrigSize = document.getElementById('pdfCompOrigSize');
    const pdfCompFinalSize = document.getElementById('pdfCompFinalSize');
    const pdfCompSavedPct = document.getElementById('pdfCompSavedPct');
    const pdfCompNote = document.getElementById('pdfCompNote');
    const btnPreviewCompressedPdf = document.getElementById('btnPreviewCompressedPdf');
    const btnDownloadCompressedPdf = document.getElementById('btnDownloadCompressedPdf');

    // Merge & Split controls
    const btnMergeAddFiles = document.getElementById('btnMergeAddFiles');
    const pdfSourcesList = document.getElementById('pdfSourcesList');
    const btnDownloadMerged = document.getElementById('btnDownloadMerged');
    const pdfSplitRangeInput = document.getElementById('pdfSplitRangeInput');
    const btnDownloadRangePdf = document.getElementById('btnDownloadRangePdf');
    const pdfSplitEveryN = document.getElementById('pdfSplitEveryN');
    const btnSplitEveryN = document.getElementById('btnSplitEveryN');
    const btnSplitSelectedBtn = document.getElementById('btnSplitSelectedBtn');

    // State
    let sources = [];
    let pages = [];
    let activePageIdx = 0;
    let viewScale = 1.15;
    let activeMode = 'edit';
    let activeTool = 'select';
    let selectedAnnId = null;

    let undoStack = [];
    let redoStack = [];

    // Image & signature asset registry
    const imageDataUrlMap = new Map();
    const imageObjMap = new Map();
    let activeSigKey = null;
    let activeStampKey = null;

    // Compression state
    let compPreset = 'medium';
    let compressedBytes = null;
    let compressedPreviewDoc = null;
    let isPreviewingCompressed = false;
    let compressHistoryId = null;

    function getActivePage() {
      return pages[activePageIdx] || null;
    }

    /* ---------------------------- Activity history ---------------------------- */
    function pdfInputMeta() {
      const totalSize = sources.reduce((acc, s) => acc + (s.size || 0), 0);
      return {
        originalSize: totalSize > 0 ? totalSize : null,
        originalName:
          sources.length === 1 ? sources[0].name : sources.map((s) => s.name).join(', ')
      };
    }

    function logPdfHistory(entry, blob) {
      try {
        if (PixShrink.history) PixShrink.history.log(entry, blob);
      } catch (_) {}
    }

    function logPdfFailed(entry) {
      try {
        if (PixShrink.history) PixShrink.history.logFailed(entry);
      } catch (_) {}
    }

    function snapshotAnnotations() {
      return pages.map((p) => ({ id: p.id, annotations: JSON.parse(JSON.stringify(p.annotations)) }));
    }

    function pushAnnHistory() {
      undoStack.push(snapshotAnnotations());
      if (undoStack.length > 35) undoStack.shift();
      redoStack = [];
      updateUndoRedoUI();
    }

    function updateUndoRedoUI() {
      btnPdfUndo.disabled = undoStack.length === 0;
      btnPdfRedo.disabled = redoStack.length === 0;
      btnDeleteAnn.disabled = !selectedAnnId;
    }

    function setMode(mode) {
      activeMode = mode;
      pdfModeTabs.querySelectorAll('.tab-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.mode === mode);
      });
      panelModeEdit.classList.toggle('hidden', mode !== 'edit');
      panelModeCompress.classList.toggle('hidden', mode !== 'compress');
      panelModeMerge.classList.toggle('hidden', mode !== 'merge');
      panelModeSplit.classList.toggle('hidden', mode !== 'split');
    }

    function applyHashMode() {
      const h = (global.location.hash || '').replace('#', '').toLowerCase();
      if (['compress', 'merge', 'split', 'edit'].includes(h)) {
        setMode(h);
      }
    }

    applyHashMode();
    global.addEventListener('hashchange', applyHashMode);

    pdfModeTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-btn');
      if (btn) setMode(btn.dataset.mode);
    });

    async function handlePdfFiles(files) {
      let addedPages = 0;
      for (const file of files) {
        try {
          const src = await loadPdfSource(file);
          const sourceIndex = sources.length;
          sources.push(src);

          for (let p = 0; p < src.pageCount; p++) {
            pages.push({
              id: uid('pg'),
              sourceIndex,
              sourcePageIndex: p,
              rotation: 0,
              selected: false,
              pageSize: 'original',
              orientation: 'auto',
              customWmm: 210,
              customHmm: 297,
              annotations: []
            });
            addedPages++;
          }
        } catch (err) {
          toast.error(t('pdf.toastReadErr', null, 'Failed to read PDF'), err.message);
        }
      }

      if (addedPages > 0) {
        setDirty(true);
        isPreviewingCompressed = false;
        compressedBytes = null;
        compressedPreviewDoc = null;
        pdfCompResultSection.classList.add('hidden');
        dropzoneEl.classList.add('hidden');
        workspaceEl.classList.remove('hidden');

        if (sources.length === 1) {
          pdfOutputName.value = getBaseName(sources[0].name) + '-edited';
        } else {
          pdfOutputName.value = 'merged-document';
        }

        updateDocHeader();
        renderSourcesList();
        await renderThumbnails();
        await renderCurrentPage();
        toast.success(
          t('pdf.toastReadyTitle', null, 'PDF ready'),
          t('pdf.toastReadyMsg', { n: addedPages }, `Loaded ${addedPages} page${addedPages > 1 ? 's' : ''}.`)
        );
      }
    }

    function updateDocHeader() {
      const totalBytes = sources.reduce((acc, s) => acc + s.size, 0);
      pdfDocName.textContent =
        sources.length === 1
          ? sources[0].name
          : t('pdf.docCombined', { n: sources.length }, `${sources.length} PDF files combined`);
      const unit = pages.length === 1 ? t('common.page', null, 'page') : t('common.pages', null, 'pages');
      pdfDocMeta.textContent = t(
        'pdf.docMeta',
        { size: formatBytes(totalBytes), n: pages.length, unit },
        `${formatBytes(totalBytes)} • ${pages.length} page${pages.length === 1 ? '' : 's'}`
      );
      pdfPageCountBadge.textContent = String(pages.length);
    }

    function renderSourcesList() {
      pdfSourcesList.innerHTML = '';
      sources.forEach((src, i) => {
        const row = document.createElement('div');
        row.style.padding = '8px 10px';
        row.style.borderRadius = '8px';
        row.style.background = 'var(--color-surface-alt)';
        row.style.fontSize = '0.8rem';
        const unit = src.pageCount === 1 ? t('common.page', null, 'page') : t('common.pages', null, 'pages');
        row.innerHTML = `<div style="font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${i + 1}. ${escapeHtml(src.name)}</div><div class="text-muted">${formatBytes(src.size)} • ${src.pageCount} ${escapeHtml(unit)}</div>`;
        pdfSourcesList.appendChild(row);
      });
    }

    function escapeHtml(str) {
      const d = document.createElement('div');
      d.textContent = str;
      return d.innerHTML;
    }

    let dragThumbIdx = null;

    async function renderThumbnails() {
      pdfThumbList.innerHTML = '';
      for (let i = 0; i < pages.length; i++) {
        const pg = pages[i];
        const src = sources[pg.sourceIndex];

        const item = document.createElement('div');
        item.className = `pdf-thumb-item ${i === activePageIdx ? 'active' : ''} ${pg.selected ? 'selected' : ''}`;
        item.draggable = true;

        item.addEventListener('dragstart', () => {
          dragThumbIdx = i;
        });
        item.addEventListener('dragover', (e) => e.preventDefault());
        item.addEventListener('drop', async (e) => {
          e.preventDefault();
          if (dragThumbIdx === null || dragThumbIdx === i) return;
          const [moved] = pages.splice(dragThumbIdx, 1);
          pages.splice(i, 0, moved);
          activePageIdx = i;
          dragThumbIdx = null;
          await renderThumbnails();
          await renderCurrentPage();
        });

        const canvasWrap = document.createElement('div');
        canvasWrap.className = 'pdf-thumb-canvas-wrap';
        const c = document.createElement('canvas');
        canvasWrap.appendChild(c);

        const meta = document.createElement('div');
        meta.className = 'pdf-thumb-meta';

        const leftMeta = document.createElement('label');
        leftMeta.style.display = 'inline-flex';
        leftMeta.style.alignItems = 'center';
        leftMeta.style.gap = '6px';
        leftMeta.style.cursor = 'pointer';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = pg.selected;
        cb.addEventListener('click', (e) => e.stopPropagation());
        cb.addEventListener('change', () => {
          pg.selected = cb.checked;
          item.classList.toggle('selected', pg.selected);
        });
        const lbl = document.createElement('span');
        lbl.textContent = t('pdf.pageNum', { n: i + 1 }, `Page ${i + 1}`);
        leftMeta.appendChild(cb);
        leftMeta.appendChild(lbl);

        const acts = document.createElement('div');
        acts.className = 'pdf-thumb-actions';

        const mkBtn = (txt, title, fn) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn btn-ghost btn-sm';
          b.style.padding = '2px 5px';
          b.title = title;
          b.textContent = txt;
          b.addEventListener('click', async (e) => {
            e.stopPropagation();
            await fn();
          });
          return b;
        };

        acts.appendChild(
          mkBtn('↑', t('pdf.thumbMoveUp', null, 'Move up'), async () => {
            if (i === 0) return;
            [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]];
            activePageIdx = i - 1;
            await renderThumbnails();
            await renderCurrentPage();
          })
        );
        acts.appendChild(
          mkBtn('↓', t('pdf.thumbMoveDown', null, 'Move down'), async () => {
            if (i >= pages.length - 1) return;
            [pages[i + 1], pages[i]] = [pages[i], pages[i + 1]];
            activePageIdx = i + 1;
            await renderThumbnails();
            await renderCurrentPage();
          })
        );
        acts.appendChild(
          mkBtn('↻', t('pdf.thumbRotate', null, 'Rotate 90°'), async () => {
            pg.rotation = (pg.rotation + 90) % 360;
            await renderThumbnails();
            if (activePageIdx === i) await renderCurrentPage();
          })
        );
        acts.appendChild(
          mkBtn('⧉', t('pdf.thumbDuplicate', null, 'Duplicate page'), async () => {
            const copy = JSON.parse(JSON.stringify(pg));
            copy.id = uid('pg');
            copy.selected = false;
            pages.splice(i + 1, 0, copy);
            updateDocHeader();
            await renderThumbnails();
          })
        );
        acts.appendChild(
          mkBtn('✕', t('pdf.thumbDelete', null, 'Delete page'), async () => {
            if (pages.length <= 1) {
              toast.warning(
                t('pdf.toastCannotDelTitle', null, 'Cannot delete'),
                t('pdf.toastCannotDelMsg', null, 'A PDF must keep at least one page.')
              );
              return;
            }
            pages.splice(i, 1);
            activePageIdx = clamp(activePageIdx, 0, pages.length - 1);
            updateDocHeader();
            await renderThumbnails();
            await renderCurrentPage();
          })
        );

        meta.appendChild(leftMeta);
        meta.appendChild(acts);

        item.addEventListener('click', async () => {
          activePageIdx = i;
          selectedAnnId = null;
          updateUndoRedoUI();
          pdfThumbList.querySelectorAll('.pdf-thumb-item').forEach((el, idx) => {
            el.classList.toggle('active', idx === activePageIdx);
          });
          await renderCurrentPage();
        });

        item.appendChild(canvasWrap);
        item.appendChild(meta);
        pdfThumbList.appendChild(item);

        // Render thumbnail asynchronously
        if (src) {
          renderPageToCanvas(src.pdfDoc, pg.sourcePageIndex + 1, c, {
            scale: 0.28,
            extraRotation: pg.rotation
          }).catch(() => {});
        }
      }
    }

    async function renderCurrentPage() {
      if (!pages.length) return;
      activePageIdx = clamp(activePageIdx, 0, pages.length - 1);

      pdfPreviewModeBadge.classList.toggle('hidden', !isPreviewingCompressed);
      btnExitCompPreview.classList.toggle('hidden', !isPreviewingCompressed);

      if (isPreviewingCompressed && compressedPreviewDoc) {
        const pNum = clamp(activePageIdx + 1, 1, compressedPreviewDoc.numPages);
        pdfPageIndicator.textContent = t(
          'pdf.compPageOf',
          { cur: pNum, total: compressedPreviewDoc.numPages },
          `Compressed Page ${pNum} of ${compressedPreviewDoc.numPages}`
        );
        const dims = await renderPageToCanvas(compressedPreviewDoc, pNum, pdfRenderCanvas, {
          scale: viewScale
        });
        pdfOverlayCanvas.width = dims.width;
        pdfOverlayCanvas.height = dims.height;
        pdfOverlayCanvas.getContext('2d').clearRect(0, 0, dims.width, dims.height);
        return;
      }

      const pg = getActivePage();
      const src = sources[pg.sourceIndex];
      if (!src) return;

      pdfPageIndicator.textContent = t(
        'pdf.pageOf',
        { cur: activePageIdx + 1, total: pages.length },
        `Page ${activePageIdx + 1} of ${pages.length}`
      );
      btnPrevPage.disabled = activePageIdx === 0;
      btnNextPage.disabled = activePageIdx >= pages.length - 1;

      const dims = await renderPageToCanvas(src.pdfDoc, pg.sourcePageIndex + 1, pdfRenderCanvas, {
        scale: viewScale,
        extraRotation: pg.rotation
      });

      pdfOverlayCanvas.width = dims.width;
      pdfOverlayCanvas.height = dims.height;
      renderAnnotationsOverlay(pdfOverlayCanvas, pg.annotations, selectedAnnId, imageObjMap);

      // Sync page settings panel to current page
      pdfPageSizeSelect.value = pg.pageSize || 'original';
      pdfCustomSizeRow.classList.toggle('hidden', pdfPageSizeSelect.value !== 'Custom');
      pdfCustomWmm.value = pg.customWmm || 210;
      pdfCustomHmm.value = pg.customHmm || 297;
      pdfOrientationSelect.value = pg.orientation || 'auto';
    }

    // Dropzone init
    const dz = createDropzone({
      element: dropzoneEl,
      input: fileInputEl,
      multiple: true,
      mode: 'pdf',
      onFiles: handlePdfFiles
    });

    btnPdfAddMore.addEventListener('click', () => dz && dz.openPicker());
    btnMergeAddFiles.addEventListener('click', () => dz && dz.openPicker());

    btnPdfRemoveAll.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: t('pdf.removeConfirmTitle', null, 'Remove PDF document?'),
        message: t('pdf.removeConfirmMsg', null, 'Clear all loaded PDF files and unsaved edits from browser memory?'),
        confirmText: t('pdf.removePdf', null, 'Remove PDF'),
        danger: true
      });
      if (!ok) return;
      sources = [];
      pages = [];
      undoStack = [];
      redoStack = [];
      activePageIdx = 0;
      selectedAnnId = null;
      compressedBytes = null;
      compressedPreviewDoc = null;
      isPreviewingCompressed = false;
      setDirty(false);
      workspaceEl.classList.add('hidden');
      dropzoneEl.classList.remove('hidden');
    });

    // Page navigation & zoom
    btnPrevPage.addEventListener('click', async () => {
      if (activePageIdx > 0) {
        activePageIdx--;
        selectedAnnId = null;
        await renderThumbnails();
        await renderCurrentPage();
      }
    });

    btnNextPage.addEventListener('click', async () => {
      if (activePageIdx < pages.length - 1) {
        activePageIdx++;
        selectedAnnId = null;
        await renderThumbnails();
        await renderCurrentPage();
      }
    });

    function setZoom(next) {
      viewScale = clamp(next, 0.5, 2.4);
      pdfZoomLabel.textContent = `${Math.round((viewScale / 1.15) * 100)}%`;
      renderCurrentPage();
    }

    btnPdfZoomOut.addEventListener('click', () => setZoom(viewScale - 0.15));
    btnPdfZoomIn.addEventListener('click', () => setZoom(viewScale + 0.15));

    // Bulk Page Selection Actions
    btnSelectAllPages.addEventListener('click', () => {
      pages.forEach((p) => (p.selected = true));
      renderThumbnails();
    });
    btnSelectNonePages.addEventListener('click', () => {
      pages.forEach((p) => (p.selected = false));
      renderThumbnails();
    });
    btnRotateSelected.addEventListener('click', async () => {
      const sel = pages.filter((p) => p.selected);
      const targets = sel.length ? sel : [getActivePage()].filter(Boolean);
      targets.forEach((p) => (p.rotation = (p.rotation + 90) % 360));
      await renderThumbnails();
      await renderCurrentPage();
    });
    btnDeleteSelected.addEventListener('click', async () => {
      const selCount = pages.filter((p) => p.selected).length;
      if (!selCount) {
        toast.warning(
          t('pdf.toastNoSelTitle', null, 'No pages selected'),
          t('pdf.toastNoSelCheck', null, 'Check one or more page boxes first.')
        );
        return;
      }
      if (selCount >= pages.length) {
        toast.error(
          t('pdf.toastCannotDelAllTitle', null, 'Cannot delete all pages'),
          t('pdf.toastCannotDelAllMsg', null, 'Keep at least one page in the document.')
        );
        return;
      }
      pages = pages.filter((p) => !p.selected);
      activePageIdx = clamp(activePageIdx, 0, pages.length - 1);
      updateDocHeader();
      await renderThumbnails();
      await renderCurrentPage();
    });

    async function exportPageSubset(subsetPages, filenameSuffix) {
      if (!subsetPages.length) {
        toast.warning(
          t('pdf.toastNoSelTitle', null, 'No pages selected'),
          t('pdf.toastNoSelExport', null, 'Select at least one page to export.')
        );
        return;
      }
      const isSplit = filenameSuffix === '-split';
      const pageNumbers = subsetPages.map((p) => pages.indexOf(p) + 1).filter((n) => n > 0);
      const pageListText = pageNumbers.length && pageNumbers.length <= 12 ? `: ${pageNumbers.join(', ')}` : '';
      const details = isSplit
        ? `Extracted by page range • ${subsetPages.length} page(s)${pageListText}`
        : `Extracted selected pages • ${subsetPages.length} page(s)${pageListText}`;
      const outName = sanitizeFilename(pdfOutputName.value, 'document') + filenameSuffix + '.pdf';
      const meta = pdfInputMeta();
      const baseEntry = {
        kind: 'pdf',
        toolId: isSplit ? 'pdfSplit' : 'pdfExtract',
        categories: ['editing'],
        fileName: outName,
        originalName: meta.originalName,
        originalSize: meta.originalSize,
        originalFormat: 'PDF',
        outputFormat: 'PDF',
        pageCount: subsetPages.length,
        details
      };
      try {
        const bytes = await buildMergedBytesFromPages(sources, subsetPages, (doc, page, model) =>
          bakeAnnotationsToPdfPage(doc, page, model, imageDataUrlMap)
        );
        const blob = new Blob([bytes], { type: 'application/pdf' });
        downloadBlob(blob, outName);
        toast.success(t('pdf.toastExported', null, 'PDF exported'), `${outName} (${subsetPages.length} ${t('common.pages', null, 'pages')})`);
        logPdfHistory({ ...baseEntry, finalSize: blob.size }, blob);
      } catch (err) {
        toast.error(t('pdf.toastExportFail', null, 'PDF export failed'), err.message);
        logPdfFailed({ ...baseEntry, details: `${details} • ${err.message}` });
      }
    }

    btnExtractSelected.addEventListener('click', () => {
      const sel = pages.filter((p) => p.selected);
      exportPageSubset(sel, '-extracted');
    });
    btnSplitSelectedBtn.addEventListener('click', () => {
      const sel = pages.filter((p) => p.selected);
      exportPageSubset(sel, '-extracted');
    });

    // Annotation Tool Selection
    function updateToolHint() {
      pdfToolHint.textContent = t(`pdf.hint.${activeTool}`, null, '');
    }

    pdfToolButtons.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      activeTool = chip.dataset.tool;
      pdfToolButtons.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      updateToolHint();

      pdfSigPanel.classList.toggle('hidden', activeTool !== 'signature');
      pdfImgPanel.classList.toggle('hidden', activeTool !== 'image');
      pdfTextPropGroup.classList.toggle('hidden', activeTool !== 'text' && activeTool !== 'date');

      if (activeTool === 'date') {
        pdfAnnText.value = new Date().toISOString().slice(0, 10);
      } else if (activeTool === 'highlight' && pdfAnnColor.value === '#4f46e5') {
        pdfAnnColor.value = '#fde047';
      }
      pdfOverlayCanvas.style.cursor = activeTool === 'select' ? 'default' : 'crosshair';
    });

    pdfAnnSize.addEventListener('input', () => {
      pdfAnnSizeLabel.textContent = pdfAnnSize.value;
    });

    // Signature Pad
    const sigCtx = pdfSigPad.getContext('2d');
    sigCtx.lineWidth = 2.4;
    sigCtx.lineCap = 'round';
    sigCtx.strokeStyle = '#0f172a';
    let sigDrawing = false;
    let sigHasInk = false;

    function getSigCoords(e) {
      const r = pdfSigPad.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / Math.max(1, r.width)) * pdfSigPad.width,
        y: ((e.clientY - r.top) / Math.max(1, r.height)) * pdfSigPad.height
      };
    }

    pdfSigPad.addEventListener('pointerdown', (e) => {
      sigDrawing = true;
      sigHasInk = true;
      const p = getSigCoords(e);
      sigCtx.beginPath();
      sigCtx.moveTo(p.x, p.y);
      pdfSigPad.setPointerCapture(e.pointerId);
    });
    pdfSigPad.addEventListener('pointermove', (e) => {
      if (!sigDrawing) return;
      const p = getSigCoords(e);
      sigCtx.lineTo(p.x, p.y);
      sigCtx.stroke();
    });
    global.addEventListener('pointerup', async () => {
      if (!sigDrawing) return;
      sigDrawing = false;
      const dataUrl = pdfSigPad.toDataURL('image/png');
      const key = uid('sig');
      imageDataUrlMap.set(key, dataUrl);
      imageObjMap.set(key, await loadImageFromUrl(dataUrl));
      activeSigKey = key;
    });
    pdfSigClear.addEventListener('click', () => {
      sigCtx.clearRect(0, 0, pdfSigPad.width, pdfSigPad.height);
      sigHasInk = false;
      activeSigKey = null;
    });

    // Image Stamp Upload
    btnPickPdfStamp.addEventListener('click', () => pdfStampInput.click());
    pdfStampInput.addEventListener('change', async () => {
      const file = pdfStampInput.files && pdfStampInput.files[0];
      if (!file) return;
      try {
        const loaded = await loadImageFromFile(file);
        // Convert to PNG/JPG dataURL via canvas so pdf-lib can always embed cleanly
        const c = document.createElement('canvas');
        c.width = loaded.width;
        c.height = loaded.height;
        c.getContext('2d').drawImage(loaded.img, 0, 0);
        const mime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
        const dataUrl = c.toDataURL(mime, 0.92);
        const key = uid('stamp');
        imageDataUrlMap.set(key, dataUrl);
        imageObjMap.set(key, loaded.img);
        activeStampKey = key;
        pdfStampStatus.textContent = t('pdf.stampReady', { name: file.name }, `Ready: ${file.name} — click on page to place.`);
      } catch (err) {
        toast.error(t('pdf.toastStampErr', null, 'Image stamp error'), err.message);
      }
      pdfStampInput.value = '';
    });

    // Interactive Overlay Pointer Events
    let pointerState = null;

    function normPos(e) {
      const r = pdfOverlayCanvas.getBoundingClientRect();
      return {
        nx: clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1),
        ny: clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1),
        px: ((e.clientX - r.left) / Math.max(1, r.width)) * pdfOverlayCanvas.width,
        py: ((e.clientY - r.top) / Math.max(1, r.height)) * pdfOverlayCanvas.height
      };
    }

    pdfOverlayCanvas.addEventListener('pointerdown', (e) => {
      if (isPreviewingCompressed) return;
      const pg = getActivePage();
      if (!pg) return;
      const pos = normPos(e);

      if (activeTool === 'select') {
        const hit = hitTestAnnotations(
          pg.annotations,
          pos.px,
          pos.py,
          pdfOverlayCanvas.width,
          pdfOverlayCanvas.height
        );
        selectedAnnId = hit ? hit.id : null;
        updateUndoRedoUI();
        renderAnnotationsOverlay(pdfOverlayCanvas, pg.annotations, selectedAnnId, imageObjMap);
        if (hit) {
          pushAnnHistory();
          pointerState = { mode: 'move', ann: hit, lastNx: pos.nx, lastNy: pos.ny };
          pdfOverlayCanvas.setPointerCapture(e.pointerId);
        }
        return;
      }

      if (activeTool === 'text' || activeTool === 'date') {
        const txt = pdfAnnText.value.trim();
        if (!txt) {
          toast.warning(
            t('pdf.toastEmptyTextTitle', null, 'Empty text'),
            t('pdf.toastEmptyTextMsg', null, 'Enter text or a date in the right panel first.')
          );
          return;
        }
        pushAnnHistory();
        const ann = {
          id: uid('ann'),
          type: activeTool,
          text: txt,
          x: pos.nx,
          y: pos.ny,
          fontSize: Number(pdfAnnSize.value) || 16,
          color: pdfAnnColor.value
        };
        pg.annotations.push(ann);
        selectedAnnId = ann.id;
        updateUndoRedoUI();
        renderAnnotationsOverlay(pdfOverlayCanvas, pg.annotations, selectedAnnId, imageObjMap);
        return;
      }

      if (activeTool === 'signature') {
        if (!activeSigKey || !sigHasInk) {
          toast.warning(
            t('pdf.toastDrawSigTitle', null, 'Draw signature first'),
            t('pdf.toastDrawSigMsg', null, 'Use the signature pad on the right before placing.')
          );
          return;
        }
        pushAnnHistory();
        const ann = {
          id: uid('ann'),
          type: 'signature',
          imageKey: activeSigKey,
          x: clamp(pos.nx - 0.11, 0, 0.78),
          y: clamp(pos.ny - 0.04, 0, 0.9),
          w: 0.22,
          h: 0.08
        };
        pg.annotations.push(ann);
        selectedAnnId = ann.id;
        updateUndoRedoUI();
        renderAnnotationsOverlay(pdfOverlayCanvas, pg.annotations, selectedAnnId, imageObjMap);
        return;
      }

      if (activeTool === 'image') {
        if (!activeStampKey) {
          toast.warning(
            t('pdf.toastChooseImgTitle', null, 'Choose image first'),
            t('pdf.toastChooseImgMsg', null, 'Pick an image on the right panel before placing.')
          );
          return;
        }
        const img = imageObjMap.get(activeStampKey);
        const ratio = img ? img.height / Math.max(1, img.width) : 0.75;
        const pageRatio = pdfOverlayCanvas.width / Math.max(1, pdfOverlayCanvas.height);
        const wNorm = 0.24;
        const hNorm = clamp(wNorm * ratio * pageRatio, 0.05, 0.5);
        pushAnnHistory();
        const ann = {
          id: uid('ann'),
          type: 'image',
          imageKey: activeStampKey,
          x: clamp(pos.nx - wNorm / 2, 0, 1 - wNorm),
          y: clamp(pos.ny - hNorm / 2, 0, 1 - hNorm),
          w: wNorm,
          h: hNorm
        };
        pg.annotations.push(ann);
        selectedAnnId = ann.id;
        updateUndoRedoUI();
        renderAnnotationsOverlay(pdfOverlayCanvas, pg.annotations, selectedAnnId, imageObjMap);
        return;
      }

      // Freehand / shapes / highlight
      pushAnnHistory();
      if (activeTool === 'draw') {
        const ann = {
          id: uid('ann'),
          type: 'draw',
          color: pdfAnnColor.value,
          strokeWidth: Math.max(2, Number(pdfAnnSize.value) / 5),
          points: [{ x: pos.nx, y: pos.ny }]
        };
        pg.annotations.push(ann);
        pointerState = { mode: 'draw', ann };
      } else {
        const ann = {
          id: uid('ann'),
          type: activeTool,
          color: pdfAnnColor.value,
          strokeWidth: Math.max(2, Number(pdfAnnSize.value) / 5),
          x: pos.nx,
          y: pos.ny,
          w: 0,
          h: 0
        };
        pg.annotations.push(ann);
        pointerState = { mode: 'shape', ann };
      }
      selectedAnnId = pointerState.ann.id;
      updateUndoRedoUI();
      pdfOverlayCanvas.setPointerCapture(e.pointerId);
    });

    pdfOverlayCanvas.addEventListener('pointermove', (e) => {
      if (!pointerState) return;
      const pg = getActivePage();
      if (!pg) return;
      const pos = normPos(e);

      if (pointerState.mode === 'move') {
        moveAnnotation(pointerState.ann, pos.nx - pointerState.lastNx, pos.ny - pointerState.lastNy);
        pointerState.lastNx = pos.nx;
        pointerState.lastNy = pos.ny;
      } else if (pointerState.mode === 'draw') {
        pointerState.ann.points.push({ x: pos.nx, y: pos.ny });
      } else if (pointerState.mode === 'shape') {
        pointerState.ann.w = pos.nx - pointerState.ann.x;
        pointerState.ann.h = pos.ny - pointerState.ann.y;
      }
      renderAnnotationsOverlay(pdfOverlayCanvas, pg.annotations, selectedAnnId, imageObjMap);
    });

    global.addEventListener('pointerup', () => {
      pointerState = null;
    });

    // Undo / Redo / Delete annotation
    btnPdfUndo.addEventListener('click', () => {
      if (!undoStack.length) return;
      redoStack.push(snapshotAnnotations());
      const prev = undoStack.pop();
      prev.forEach((snap) => {
        const pg = pages.find((p) => p.id === snap.id);
        if (pg) pg.annotations = snap.annotations;
      });
      selectedAnnId = null;
      updateUndoRedoUI();
      renderCurrentPage();
    });

    btnPdfRedo.addEventListener('click', () => {
      if (!redoStack.length) return;
      undoStack.push(snapshotAnnotations());
      const next = redoStack.pop();
      next.forEach((snap) => {
        const pg = pages.find((p) => p.id === snap.id);
        if (pg) pg.annotations = snap.annotations;
      });
      selectedAnnId = null;
      updateUndoRedoUI();
      renderCurrentPage();
    });

    btnDeleteAnn.addEventListener('click', () => {
      const pg = getActivePage();
      if (!pg || !selectedAnnId) return;
      pushAnnHistory();
      pg.annotations = pg.annotations.filter((a) => a.id !== selectedAnnId);
      selectedAnnId = null;
      updateUndoRedoUI();
      renderAnnotationsOverlay(pdfOverlayCanvas, pg.annotations, null, imageObjMap);
    });

    // Page Settings
    pdfPageSizeSelect.addEventListener('change', () => {
      pdfCustomSizeRow.classList.toggle('hidden', pdfPageSizeSelect.value !== 'Custom');
    });

    function applyPageSettingsTo(targets) {
      targets.forEach((pg) => {
        pg.pageSize = pdfPageSizeSelect.value;
        pg.orientation = pdfOrientationSelect.value;
        pg.customWmm = Number(pdfCustomWmm.value) || 210;
        pg.customHmm = Number(pdfCustomHmm.value) || 297;
      });
      toast.success(
        t('pdf.toastPageSetTitle', null, 'Page settings saved'),
        t(
          'pdf.toastPageSetMsg',
          { size: pdfPageSizeSelect.value, orient: pdfOrientationSelect.value, n: targets.length },
          `Applied ${pdfPageSizeSelect.value} (${pdfOrientationSelect.value}) to ${targets.length} page${targets.length > 1 ? 's' : ''} on export.`
        )
      );
    }

    btnApplyPageSettings.addEventListener('click', () => {
      const pg = getActivePage();
      if (pg) applyPageSettingsTo([pg]);
    });
    btnApplyAllPageSettings.addEventListener('click', () => applyPageSettingsTo(pages));

    // Download Edited / Merged PDF
    async function exportFullPdf(suffix = '') {
      if (!pages.length) return;
      const isMerge = suffix === '-merged';
      const annotationCount = pages.reduce((acc, p) => acc + (p.annotations ? p.annotations.length : 0), 0);
      const details = isMerge
        ? `${pages.length} page(s) combined from ${sources.length} source file(s)`
        : `${pages.length} page(s)${annotationCount ? ` • ${annotationCount} annotation(s) applied` : ''}`;
      const filename = sanitizeFilename(pdfOutputName.value, 'document') + suffix + '.pdf';
      const meta = pdfInputMeta();
      const baseEntry = {
        kind: 'pdf',
        toolId: isMerge ? 'pdfMerge' : 'pdfEditor',
        categories: ['editing'],
        fileName: filename,
        originalName: meta.originalName,
        originalSize: meta.originalSize,
        originalFormat: 'PDF',
        outputFormat: 'PDF',
        pageCount: pages.length,
        details
      };
      try {
        const bytes = await buildMergedBytesFromPages(sources, pages, (doc, page, model) =>
          bakeAnnotationsToPdfPage(doc, page, model, imageDataUrlMap)
        );
        const blob = new Blob([bytes], { type: 'application/pdf' });
        downloadBlob(blob, filename);
        toast.success(t('pdf.toastDlOk', null, 'PDF downloaded'), filename);
        logPdfHistory({ ...baseEntry, finalSize: blob.size }, blob);
      } catch (err) {
        toast.error(t('pdf.toastExportFail', null, 'PDF export failed'), err.message);
        logPdfFailed({ ...baseEntry, details: `${details} • ${err.message}` });
      }
    }

    btnPdfDownload.addEventListener('click', () => exportFullPdf(''));
    btnDownloadMerged.addEventListener('click', () => exportFullPdf('-merged'));

    // Compress PDF
    pdfCompressPresets.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      compPreset = chip.dataset.cpreset;
      pdfCompressPresets.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      pdfCompPresetDesc.textContent = t(`pdf.preset.${compPreset}`, null, PDF_COMPRESS_PRESETS[compPreset].label);
    });

    btnRunPdfCompress.addEventListener('click', async () => {
      if (!pages.length) return;
      let histId = null;
      try {
        btnRunPdfCompress.disabled = true;
        pdfCompProgressWrap.classList.remove('hidden');
        pdfCompProgressBar.style.width = '0%';
        pdfCompProgressPct.textContent = '0%';

        // Genuine long-running operation: record Processing up-front, then
        // complete/fail this same record when compression actually finishes.
        try {
          if (PixShrink.history) {
            const metaStart = pdfInputMeta();
            histId = PixShrink.history.begin({
              kind: 'pdf',
              toolId: 'pdfCompress',
              categories: ['compression'],
              fileName: sanitizeFilename(pdfOutputName.value, 'document') + '-compressed.pdf',
              originalName: metaStart.originalName,
              originalSize: metaStart.originalSize,
              originalFormat: 'PDF',
              outputFormat: 'PDF',
              pageCount: pages.length,
              details: `${PDF_COMPRESS_PRESETS[compPreset].label} • Compressing ${pages.length} page(s)…`
            });
            compressHistoryId = histId;
          }
        } catch (_) {
          histId = null;
        }

        // Build current edited state first so compression includes edits/reorders
        const currentBytes = await buildMergedBytesFromPages(sources, pages, (doc, page, model) =>
          bakeAnnotationsToPdfPage(doc, page, model, imageDataUrlMap)
        );
        const origTotalSize = sources.length === 1 && !pages.some((p) => p.annotations.length)
          ? sources[0].size
          : currentBytes.byteLength;

        const res = await compressPdfBytes(currentBytes, compPreset, (pct, p, total) => {
          pdfCompProgressBar.style.width = `${pct}%`;
          pdfCompProgressPct.textContent = `${pct}%`;
          pdfCompProgressText.textContent = t(
            'pdf.compressingPage',
            { p, total },
            `Compressing page ${p} of ${total}...`
          );
        });

        compressedBytes = res.bytes;
        compressedPreviewDoc = await loadPdfDocument(compressedBytes);

        const { savedBytes, percent, increased } = calcSavings(origTotalSize, compressedBytes.byteLength);
        pdfCompOrigSize.textContent = formatBytes(origTotalSize);
        pdfCompFinalSize.textContent = formatBytes(compressedBytes.byteLength);
        pdfCompSavedPct.textContent = increased
          ? t('comp.largerPct', { pct: Math.abs(percent).toFixed(1) }, `+${Math.abs(percent).toFixed(1)}% larger`)
          : t('pdf.compSavedFmt', { saved: formatBytes(savedBytes), pct: percent.toFixed(1) }, `${formatBytes(savedBytes)} (${percent.toFixed(1)}% saved)`);
        pdfCompSavedPct.className = `stat-value ${increased ? 'text-danger' : 'text-success'}`;
        pdfCompNote.textContent = res.note || '';
        pdfCompResultSection.classList.remove('hidden');
        toast.success(
          t('pdf.toastCompOk', null, 'PDF compressed'),
          t('pdf.toastCompOkMsg', { size: formatBytes(compressedBytes.byteLength) }, `Final size: ${formatBytes(compressedBytes.byteLength)}`)
        );
        try {
          if (histId && PixShrink.history) {
            const doneDetails = [
              PDF_COMPRESS_PRESETS[compPreset].label,
              `${pages.length} page(s)`
            ];
            if (res.note) doneDetails.push(res.note);
            PixShrink.history.update(
              histId,
              {
                status: 'completed',
                originalSize: origTotalSize,
                finalSize: compressedBytes.byteLength,
                pageCount: pages.length,
                details: doneDetails.join(' • ')
              },
              new Blob([compressedBytes], { type: 'application/pdf' })
            );
          }
        } catch (_) {}
      } catch (err) {
        toast.error(t('pdf.toastCompErr', null, 'PDF compression error'), err.message);
        try {
          if (histId && PixShrink.history) {
            PixShrink.history.update(histId, {
              status: 'failed',
              details: `${PDF_COMPRESS_PRESETS[compPreset].label} • ${err.message}`
            });
          }
        } catch (_) {}
      } finally {
        btnRunPdfCompress.disabled = false;
      }
    });

    btnPreviewCompressedPdf.addEventListener('click', () => {
      if (!compressedPreviewDoc) return;
      isPreviewingCompressed = true;
      renderCurrentPage();
    });

    btnExitCompPreview.addEventListener('click', () => {
      isPreviewingCompressed = false;
      renderCurrentPage();
    });

    btnDownloadCompressedPdf.addEventListener('click', () => {
      if (!compressedBytes) return;
      const filename = sanitizeFilename(pdfOutputName.value, 'document') + '-compressed.pdf';
      const blob = new Blob([compressedBytes], { type: 'application/pdf' });
      downloadBlob(blob, filename);
      toast.success(t('pdf.toastCompDlOk', null, 'Compressed PDF downloaded'), filename);
      // The compression run already created the (now Completed) history
      // record with this file stored; only log here if that did not happen.
      if (!compressHistoryId) {
        const meta = pdfInputMeta();
        logPdfHistory(
          {
            kind: 'pdf',
            toolId: 'pdfCompress',
            categories: ['compression'],
            fileName: filename,
            originalName: meta.originalName,
            originalSize: meta.originalSize,
            finalSize: blob.size,
            originalFormat: 'PDF',
            outputFormat: 'PDF',
            pageCount: pages.length,
            details: `${PDF_COMPRESS_PRESETS[compPreset].label} • ${pages.length} page(s)`
          },
          blob
        );
      }
    });

    // Split by range & Split every N
    btnDownloadRangePdf.addEventListener('click', () => {
      const indices = parsePageRanges(pdfSplitRangeInput.value, pages.length);
      if (!indices.length) {
        toast.warning(
          t('pdf.toastBadRangeTitle', null, 'Invalid page range'),
          t('pdf.toastBadRangeMsg', null, 'Enter pages like "1-3, 5" within total page count.')
        );
        return;
      }
      const subset = indices.map((idx) => pages[idx]);
      exportPageSubset(subset, '-split');
    });

    btnSplitEveryN.addEventListener('click', async () => {
      if (!pages.length) return;
      try {
        const n = clamp(Number(pdfSplitEveryN.value) || 1, 1, pages.length);
        const parts = await splitPdfEveryN(sources, pages, n, pdfOutputName.value);
        if (parts.length === 1) {
          downloadBlob(parts[0].blob, parts[0].filename);
        } else {
          await downloadAsZip(parts, `${sanitizeFilename(pdfOutputName.value, 'document')}-split.zip`);
        }
        toast.success(
          t('pdf.toastSplitOk', null, 'PDF split complete'),
          t('pdf.toastSplitOkMsg', { n: parts.length }, `Created ${parts.length} PDF part${parts.length > 1 ? 's' : ''}.`)
        );
        const meta = pdfInputMeta();
        parts.forEach((part, idx) => {
          logPdfHistory(
            {
              kind: 'pdf',
              toolId: 'pdfSplit',
              categories: ['editing'],
              fileName: part.filename,
              originalName: meta.originalName,
              originalSize: meta.originalSize,
              finalSize: part.blob.size,
              originalFormat: 'PDF',
              outputFormat: 'PDF',
              pageCount: part.pageCount,
              details:
                `Split every ${n} page(s) • Part ${idx + 1} of ${parts.length}` +
                (parts.length > 1 ? ' • Included in ZIP batch' : '')
            },
            part.blob
          );
        });
      } catch (err) {
        toast.error(t('pdf.toastSplitFail', null, 'Split failed'), err.message);
        const meta = pdfInputMeta();
        logPdfFailed({
          kind: 'pdf',
          toolId: 'pdfSplit',
          categories: ['editing'],
          fileName: sanitizeFilename(pdfOutputName.value, 'document') + '-split.pdf',
          originalName: meta.originalName,
          originalSize: meta.originalSize,
          originalFormat: 'PDF',
          outputFormat: 'PDF',
          pageCount: pages.length,
          details: err.message
        });
      }
    });

    if (PixShrink.i18n && typeof PixShrink.i18n.subscribe === 'function') {
      PixShrink.i18n.subscribe(() => {
        pdfCompPresetDesc.textContent = t(`pdf.preset.${compPreset}`, null, PDF_COMPRESS_PRESETS[compPreset].label);
        updateToolHint();
        if (pages.length) {
          updateDocHeader();
          renderSourcesList();
          renderThumbnails();
          renderCurrentPage();
        }
      });
    }
  });
})(window);
