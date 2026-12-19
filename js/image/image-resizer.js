/* ==========================================================================
   PixShrink Image Resizer & Transform Helper
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  const DIMENSION_PRESETS = [
    { id: 'original', label: 'Original Dimensions', width: null, height: null },
    { id: '1920x1080', label: '1920 × 1080 (Full HD)', width: 1920, height: 1080 },
    { id: '1280x720', label: '1280 × 720 (HD)', width: 1280, height: 720 },
    { id: '1080x1080', label: '1080 × 1080 (Square)', width: 1080, height: 1080 },
    { id: '1080x1350', label: '1080 × 1350 (Portrait 4:5)', width: 1080, height: 1350 },
    { id: '1080x1920', label: '1080 × 1920 (Story 9:16)', width: 1080, height: 1920 },
    { id: '800x600', label: '800 × 600 (SVGA)', width: 800, height: 600 },
    { id: '640x480', label: '640 × 480 (VGA)', width: 640, height: 480 },
    { id: 'passport-eu', label: '413 × 531 (Passport 35×45 mm @ 300 DPI)', width: 413, height: 531 },
    { id: 'passport-us', label: '600 × 600 (Passport 2×2 in @ 300 DPI)', width: 600, height: 600 },
    { id: 'custom', label: 'Custom Dimensions', width: null, height: null }
  ];

  function getRotatedBaseDimensions(naturalWidth, naturalHeight, rotationDeg) {
    const norm = ((rotationDeg % 360) + 360) % 360;
    if (norm === 90 || norm === 270) {
      return { width: naturalHeight, height: naturalWidth };
    }
    return { width: naturalWidth, height: naturalHeight };
  }

  function computeTargetDimensions({
    naturalWidth,
    naturalHeight,
    rotation = 0,
    targetWidth,
    targetHeight,
    scalePercent = 100
  }) {
    const base = getRotatedBaseDimensions(naturalWidth, naturalHeight, rotation);
    let w = Number(targetWidth);
    let h = Number(targetHeight);

    if (!w && !h) {
      const factor = Math.max(5, Math.min(200, Number(scalePercent) || 100)) / 100;
      w = Math.max(1, Math.round(base.width * factor));
      h = Math.max(1, Math.round(base.height * factor));
    } else if (w && !h) {
      h = Math.max(1, Math.round((w / base.width) * base.height));
    } else if (!w && h) {
      w = Math.max(1, Math.round((h / base.height) * base.width));
    }

    return {
      width: Math.max(1, Math.round(w)),
      height: Math.max(1, Math.round(h)),
      baseWidth: base.width,
      baseHeight: base.height
    };
  }

  function renderTransformedCanvas(img, {
    width,
    height,
    rotation = 0,
    backgroundColor = null
  }) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));

    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (backgroundColor) {
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    const norm = ((rotation % 360) + 360) % 360;
    const rad = (norm * Math.PI) / 180;

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rad);

    const drawW = norm === 90 || norm === 270 ? canvas.height : canvas.width;
    const drawH = norm === 90 || norm === 270 ? canvas.width : canvas.height;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    return canvas;
  }

  PixShrink.imageResizer = {
    DIMENSION_PRESETS,
    getRotatedBaseDimensions,
    computeTargetDimensions,
    renderTransformedCanvas
  };
})(window);
