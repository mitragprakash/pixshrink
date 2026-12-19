/* ==========================================================================
   PixShrink Interactive Image Cropper Engine
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  const ASPECT_PRESETS = [
    { id: 'free', label: 'Free', ratio: null },
    { id: 'square', label: 'Square (1:1)', ratio: 1 },
    { id: 'portrait', label: 'Portrait (3:4)', ratio: 3 / 4 },
    { id: 'landscape', label: 'Landscape (4:3)', ratio: 4 / 3 },
    { id: '3:2', label: '3:2', ratio: 3 / 2 },
    { id: '16:9', label: '16:9', ratio: 16 / 9 },
    { id: '9:16', label: '9:16', ratio: 9 / 16 },
    { id: 'custom', label: 'Custom Ratio', ratio: null }
  ];

  function createRotatedBaseCanvas(img, rotationDeg = 0, zoom = 1) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const rad = (rotationDeg * Math.PI) / 180;
    const sin = Math.abs(Math.sin(rad));
    const cos = Math.abs(Math.cos(rad));
    const bw = Math.max(1, Math.round(iw * cos + ih * sin));
    const bh = Math.max(1, Math.round(iw * sin + ih * cos));

    const canvas = document.createElement('canvas');
    canvas.width = bw;
    canvas.height = bh;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(bw / 2, bh / 2);
    ctx.rotate(rad);
    ctx.scale(zoom, zoom);
    ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
    return canvas;
  }

  function extractCroppedCanvas(baseCanvas, cropRect) {
    const sx = Math.max(0, Math.round(cropRect.x));
    const sy = Math.max(0, Math.round(cropRect.y));
    const sw = Math.max(1, Math.min(baseCanvas.width - sx, Math.round(cropRect.w)));
    const sh = Math.max(1, Math.min(baseCanvas.height - sy, Math.round(cropRect.h)));

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(baseCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return out;
  }

  PixShrink.imageCropper = {
    ASPECT_PRESETS,
    createRotatedBaseCanvas,
    extractCroppedCanvas
  };
})(window);
