/* ==========================================================================
   PixShrink Image Format Converter & Auto Suggestion Engine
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

  const OUTPUT_FORMATS = [
    { id: 'original', label: 'Keep Original', mime: null },
    { id: 'image/jpeg', label: 'JPG / JPEG', mime: 'image/jpeg' },
    { id: 'image/png', label: 'PNG (Lossless / Alpha)', mime: 'image/png' },
    { id: 'image/webp', label: 'WEBP (Modern / Alpha)', mime: 'image/webp' }
  ];

  function resolveOutputMime(selectedFormat, originalFileType) {
    if (selectedFormat && selectedFormat !== 'original') {
      return selectedFormat;
    }
    if (originalFileType === 'image/png') return 'image/png';
    if (originalFileType === 'image/webp') return 'image/webp';
    return 'image/jpeg';
  }

  function supportsTransparency(mime) {
    return mime === 'image/png' || mime === 'image/webp';
  }

  function suggestCompressionSettings({ width, height, fileSize, mime, hasAlpha }) {
    const maxDim = Math.max(width || 0, height || 0);
    let recommendedFormat = 'image/webp';
    let recommendedQuality = 78;
    let recommendedScale = 100;
    const reasons = [];

    if (hasAlpha) {
      recommendedFormat = 'image/webp';
      recommendedQuality = 82;
      reasons.push(
        t('comp.suggest.alpha', null, 'Transparency detected: WEBP preserves alpha with smaller files than PNG.')
      );
    } else if (mime === 'image/png' && fileSize > 450 * 1024) {
      recommendedFormat = 'image/jpeg';
      recommendedQuality = 80;
      reasons.push(
        t('comp.suggest.opaquePng', null, 'Opaque large PNG: converting to JPG at 80% reduces size dramatically.')
      );
    } else if (fileSize > 2 * 1024 * 1024) {
      recommendedFormat = 'image/webp';
      recommendedQuality = 72;
      reasons.push(
        t('comp.suggest.largePhoto', null, 'Large photo (>2 MB): WEBP at 72% achieves strong compression with crisp detail.')
      );
    } else {
      recommendedFormat = mime === 'image/png' ? 'image/webp' : (mime || 'image/jpeg');
      recommendedQuality = 76;
      reasons.push(
        t('comp.suggest.balanced', null, 'Balanced 76% quality keeps visual fidelity high while trimming file weight.')
      );
    }

    if (maxDim > 2560) {
      recommendedScale = Math.round((1920 / maxDim) * 100);
      reasons.push(
        t(
          'comp.suggest.highRes',
          { w: width, h: height, scale: recommendedScale },
          `Very high resolution (${width}×${height}): scaling to ${recommendedScale}% (~1920px max) saves extra bandwidth.`
        )
      );
    }

    return {
      format: recommendedFormat,
      quality: recommendedQuality,
      scalePercent: recommendedScale,
      summary: reasons.join(' ')
    };
  }

  PixShrink.imageConverter = {
    OUTPUT_FORMATS,
    resolveOutputMime,
    supportsTransparency,
    suggestCompressionSettings
  };
})(window);
