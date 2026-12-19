/* ==========================================================================
   PixShrink PDF Compression Engine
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

  const PDF_COMPRESS_PRESETS = {
    low: {
      label: 'Low Compression (High Quality)',
      scale: 1.5,
      jpegQuality: 0.82
    },
    medium: {
      label: 'Medium Compression (Balanced)',
      scale: 1.15,
      jpegQuality: 0.58
    },
    high: {
      label: 'High Compression (Smallest Size)',
      scale: 0.88,
      jpegQuality: 0.36
    }
  };

  async function compressPdfBytes(rawPdfBytes, presetKey = 'medium', onProgress = null) {
    const preset = PDF_COMPRESS_PRESETS[presetKey] || PDF_COMPRESS_PRESETS.medium;
    const { PDFDocument } = global.PDFLib;
    const { canvasToBlob } = PixShrink.utils;
    const { loadPdfDocument, renderPageToCanvas } = PixShrink.pdfRenderer;

    const pdfDoc = await loadPdfDocument(rawPdfBytes);
    const total = pdfDoc.numPages;
    const outDoc = await PDFDocument.create();

    const tempCanvas = document.createElement('canvas');

    for (let p = 1; p <= total; p++) {
      const dims = await renderPageToCanvas(pdfDoc, p, tempCanvas, {
        scale: preset.scale,
        extraRotation: 0
      });

      const jpegBlob = await canvasToBlob(tempCanvas, 'image/jpeg', preset.jpegQuality);
      const jpegBytes = await jpegBlob.arrayBuffer();
      const embeddedJpg = await outDoc.embedJpg(jpegBytes);

      const page = outDoc.addPage([dims.baseWidthPt, dims.baseHeightPt]);
      page.drawImage(embeddedJpg, {
        x: 0,
        y: 0,
        width: dims.baseWidthPt,
        height: dims.baseHeightPt
      });

      if (onProgress) {
        onProgress(Math.round((p / total) * 100), p, total);
      }
    }

    const compressedBytes = await outDoc.save({ useObjectStreams: true });

    // Also try structural re-save (preserving vector text) in case the original is already tiny text-only PDF
    if (compressedBytes.byteLength >= rawPdfBytes.byteLength) {
      try {
        const srcLib = await PDFDocument.load(rawPdfBytes, { ignoreEncryption: true });
        const structuralBytes = await srcLib.save({ useObjectStreams: true });
        if (structuralBytes.byteLength < compressedBytes.byteLength) {
          return {
            bytes: structuralBytes,
            method: 'structural',
            note: t(
              'pdf.noteStructural',
              null,
              'Document was already compact vector text; applied lossless object stream optimization.'
            )
          };
        }
      } catch (_) {}
    }

    return {
      bytes: compressedBytes,
      method: 'raster-jpeg',
      note:
        compressedBytes.byteLength >= rawPdfBytes.byteLength
          ? t(
              'pdf.noteAlreadyOptimized',
              null,
              'This PDF is already tightly optimized; try High Compression for smaller output.'
            )
          : ''
    };
  }

  PixShrink.pdfCompressor = {
    PDF_COMPRESS_PRESETS,
    compressPdfBytes
  };
})(window);
