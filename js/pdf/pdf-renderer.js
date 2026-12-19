/* ==========================================================================
   PixShrink PDF Renderer (PDF.js Wrapper)
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  function configureWorker() {
    if (!global.pdfjsLib) return false;
    const isFileProtocol = global.location && global.location.protocol === 'file:';
    if (!isFileProtocol) {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = '../vendor/pdf.worker.min.js';
    }
    return !isFileProtocol;
  }

  async function loadPdfDocument(uint8Array) {
    if (!global.pdfjsLib) {
      throw new Error('PDF.js library failed to load.');
    }
    const useWorker = configureWorker();
    // Copy buffer so PDF.js worker transfer doesn't detach caller's Uint8Array
    const dataCopy = new Uint8Array(uint8Array);
    try {
      const task = global.pdfjsLib.getDocument({
        data: dataCopy,
        disableWorker: !useWorker
      });
      return await task.promise;
    } catch (err) {
      // Fallback without worker if worker blocked
      const fallbackCopy = new Uint8Array(uint8Array);
      const task = global.pdfjsLib.getDocument({
        data: fallbackCopy,
        disableWorker: true
      });
      return await task.promise;
    }
  }

  async function renderPageToCanvas(pdfDoc, pageNumber, canvas, { scale = 1.2, extraRotation = 0 } = {}) {
    const page = await pdfDoc.getPage(pageNumber);
    const totalRot = (page.rotate + extraRotation) % 360;
    const viewport = page.getViewport({ scale, rotation: totalRot });

    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport
    }).promise;

    return {
      width: canvas.width,
      height: canvas.height,
      baseWidthPt: viewport.width / scale,
      baseHeightPt: viewport.height / scale
    };
  }

  PixShrink.pdfRenderer = {
    loadPdfDocument,
    renderPageToCanvas
  };
})(window);
