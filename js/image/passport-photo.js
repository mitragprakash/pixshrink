/* ==========================================================================
   PixShrink Passport Photo & A4 Print Sheet Engine
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  const PASSPORT_PRESETS = [
    {
      id: 'eu-35x45',
      label: '35 × 45 mm (EU / UK / India / Japan / Schengen)',
      widthMm: 35,
      heightMm: 45,
      note: 'Standard 35×45 mm frame dimensions. Verify official head-height & background rules for your country.'
    },
    {
      id: 'us-2x2',
      label: '2 × 2 in / 51 × 51 mm (USA / Visa Square)',
      widthMm: 50.8,
      heightMm: 50.8,
      note: '2×2 inch (50.8×50.8 mm) square dimensions.'
    },
    {
      id: 'ca-50x70',
      label: '50 × 70 mm (Canada)',
      widthMm: 50,
      heightMm: 70,
      note: '50×70 mm portrait dimensions.'
    },
    {
      id: 'cn-33x48',
      label: '33 × 48 mm (China)',
      widthMm: 33,
      heightMm: 48,
      note: '33×48 mm portrait dimensions.'
    },
    {
      id: 'custom',
      label: 'Custom Size (mm)',
      widthMm: 35,
      heightMm: 45,
      note: 'Custom millimeter dimensions converted at your selected print DPI.'
    }
  ];

  function mmToPx(mm, dpi = 300) {
    return Math.max(20, Math.round((mm / 25.4) * dpi));
  }

  function renderPassportPhotoCanvas(img, {
    widthPx,
    heightPx,
    zoom = 1,
    offsetX = 0,
    offsetY = 0,
    rotationDeg = 0,
    bgColor = '#ffffff',
    showGuides = false
  }) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(widthPx));
    canvas.height = Math.max(1, Math.round(heightPx));
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = bgColor || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (img) {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      // Cover scale so the photo naturally fills frame at zoom=1
      const coverScale = Math.max(canvas.width / iw, canvas.height / ih);
      const scale = coverScale * zoom;

      ctx.save();
      ctx.translate(canvas.width / 2 + offsetX, canvas.height / 2 + offsetY);
      ctx.rotate((rotationDeg * Math.PI) / 180);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, (-iw * scale) / 2, (-ih * scale) / 2, iw * scale, ih * scale);
      ctx.restore();
    }

    if (showGuides) {
      ctx.save();
      ctx.strokeStyle = 'rgba(79, 70, 229, 0.55)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = Math.max(1, canvas.width * 0.004);

      // Center vertical guide
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2, 0);
      ctx.lineTo(canvas.width / 2, canvas.height);
      ctx.stroke();

      // Approximate oval head framing guide (visual aid only)
      ctx.beginPath();
      ctx.ellipse(
        canvas.width / 2,
        canvas.height * 0.44,
        canvas.width * 0.28,
        canvas.height * 0.31,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    }

    return canvas;
  }

  function renderA4SheetCanvas(singlePhotoCanvas, {
    dpi = 300,
    copies = 8,
    gapMm = 4,
    marginMm = 10,
    showCutGuides = true,
    sheetBg = '#ffffff'
  }) {
    // A4 is 210 x 297 mm
    const sheetW = mmToPx(210, dpi);
    const sheetH = mmToPx(297, dpi);
    const marginPx = mmToPx(marginMm, dpi);
    const gapPx = mmToPx(gapMm, dpi);

    const canvas = document.createElement('canvas');
    canvas.width = sheetW;
    canvas.height = sheetH;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = sheetBg;
    ctx.fillRect(0, 0, sheetW, sheetH);

    const pw = singlePhotoCanvas.width;
    const ph = singlePhotoCanvas.height;

    const cols = Math.max(1, Math.floor((sheetW - marginPx * 2 + gapPx) / (pw + gapPx)));
    const rows = Math.max(1, Math.floor((sheetH - marginPx * 2 + gapPx) / (ph + gapPx)));
    const maxSlots = cols * rows;
    const count = Math.min(Math.max(1, copies), maxSlots);

    // Center the grid horizontally
    const usedCols = Math.min(count, cols);
    const totalGridW = usedCols * pw + (usedCols - 1) * gapPx;
    const startX = Math.max(marginPx, Math.round((sheetW - totalGridW) / 2));
    const startY = marginPx;

    for (let i = 0; i < count; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (pw + gapPx);
      const y = startY + row * (ph + gapPx);

      ctx.drawImage(singlePhotoCanvas, x, y);

      if (showCutGuides) {
        ctx.save();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = Math.max(1, Math.round(dpi / 150));
        ctx.strokeRect(x, y, pw, ph);
        ctx.restore();
      }
    }

    return { canvas, placed: count, maxSlots, cols, rows, sheetW, sheetH };
  }

  PixShrink.passportPhoto = {
    PASSPORT_PRESETS,
    mmToPx,
    renderPassportPhotoCanvas,
    renderA4SheetCanvas
  };
})(window);
