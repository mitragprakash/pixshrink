/* ==========================================================================
   PixShrink PDF Page Manager (Merge, Split, Extract, Reorder, Rotate, Page Size)
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  // Standard PDF sizes in points (1 pt = 1/72 inch)
  const PAGE_SIZES = {
    original: { label: 'Original Page Size', w: null, h: null },
    A4: { label: 'A4 (210 × 297 mm)', w: 595.28, h: 841.89 },
    A3: { label: 'A3 (297 × 420 mm)', w: 841.89, h: 1190.55 },
    Letter: { label: 'Letter (8.5 × 11 in)', w: 612, h: 792 },
    Legal: { label: 'Legal (8.5 × 14 in)', w: 612, h: 1008 },
    Custom: { label: 'Custom (mm)', w: 595.28, h: 841.89 }
  };

  function mmToPt(mm) {
    return (Number(mm) / 25.4) * 72;
  }

  function parsePageRanges(rangeStr, totalPages) {
    const indices = new Set();
    const parts = String(rangeStr || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    parts.forEach((part) => {
      if (part.includes('-')) {
        const [aRaw, bRaw] = part.split('-');
        const a = parseInt(aRaw, 10);
        const b = parseInt(bRaw, 10);
        if (Number.isFinite(a) && Number.isFinite(b)) {
          const start = Math.max(1, Math.min(a, b));
          const end = Math.min(totalPages, Math.max(a, b));
          for (let p = start; p <= end; p++) indices.add(p - 1);
        }
      } else {
        const p = parseInt(part, 10);
        if (Number.isFinite(p) && p >= 1 && p <= totalPages) {
          indices.add(p - 1);
        }
      }
    });

    return Array.from(indices).sort((a, b) => a - b);
  }

  async function loadPdfSource(file) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const pdfDoc = await PixShrink.pdfRenderer.loadPdfDocument(bytes);
    const libDoc = await global.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });

    return {
      id: PixShrink.utils.uid('pdfsrc'),
      name: file.name,
      size: file.size,
      bytes,
      pdfDoc,
      libDoc,
      pageCount: pdfDoc.numPages
    };
  }

  async function buildMergedBytesFromPages(sources, pagesList, bakePageAnnotationsFn = null) {
    const { PDFDocument, degrees } = global.PDFLib;
    const outDoc = await PDFDocument.create();

    for (let i = 0; i < pagesList.length; i++) {
      const pageModel = pagesList[i];
      const src = sources[pageModel.sourceIndex];
      if (!src) continue;

      const [copiedPage] = await outDoc.copyPages(src.libDoc, [pageModel.sourcePageIndex]);
      const existingRot = copiedPage.getRotation().angle || 0;
      const totalRot = (existingRot + (pageModel.rotation || 0)) % 360;
      if (pageModel.rotation) {
        copiedPage.setRotation(degrees(totalRot));
      }

      // Apply target page size / orientation if configured
      if (pageModel.pageSize && pageModel.pageSize !== 'original') {
        let targetW;
        let targetH;
        if (pageModel.pageSize === 'Custom') {
          targetW = mmToPt(pageModel.customWmm || 210);
          targetH = mmToPt(pageModel.customHmm || 297);
        } else {
          const preset = PAGE_SIZES[pageModel.pageSize] || PAGE_SIZES.A4;
          targetW = preset.w;
          targetH = preset.h;
        }
        if (pageModel.orientation === 'landscape' && targetW < targetH) {
          [targetW, targetH] = [targetH, targetW];
        } else if (pageModel.orientation === 'portrait' && targetW > targetH) {
          [targetW, targetH] = [targetH, targetW];
        }

        const { width: origW, height: origH } = copiedPage.getSize();
        const scale = Math.min(targetW / origW, targetH / origH);
        copiedPage.setSize(targetW, targetH);
        copiedPage.scaleContent(scale, scale);
      } else if (pageModel.orientation && pageModel.orientation !== 'auto') {
        const { width: origW, height: origH } = copiedPage.getSize();
        const needsSwap =
          (pageModel.orientation === 'landscape' && origW < origH) ||
          (pageModel.orientation === 'portrait' && origW > origH);
        if (needsSwap) {
          const targetW = origH;
          const targetH = origW;
          const scale = Math.min(targetW / origW, targetH / origH);
          copiedPage.setSize(targetW, targetH);
          copiedPage.scaleContent(scale, scale);
        }
      }

      if (bakePageAnnotationsFn && pageModel.annotations && pageModel.annotations.length) {
        await bakePageAnnotationsFn(outDoc, copiedPage, pageModel);
      }

      outDoc.addPage(copiedPage);
    }

    return await outDoc.save({ useObjectStreams: true });
  }

  async function splitPdfEveryN(sources, pagesList, chunkSize, baseName = 'split') {
    const results = [];
    const step = Math.max(1, Number(chunkSize) || 1);
    for (let i = 0; i < pagesList.length; i += step) {
      const slice = pagesList.slice(i, i + step);
      const bytes = await buildMergedBytesFromPages(sources, slice);
      const partNum = Math.floor(i / step) + 1;
      results.push({
        blob: new Blob([bytes], { type: 'application/pdf' }),
        filename: `${PixShrink.utils.getBaseName(baseName)}-part-${partNum}.pdf`,
        pageCount: slice.length
      });
    }
    return results;
  }

  PixShrink.pdfManager = {
    PAGE_SIZES,
    mmToPt,
    parsePageRanges,
    loadPdfSource,
    buildMergedBytesFromPages,
    splitPdfEveryN
  };
})(window);
