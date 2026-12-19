/* ==========================================================================
   PixShrink Image Compression Engine
   Quality presets, Target KB/MB binary search, and smart resize fallback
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

  const QUALITY_PRESETS = {
    low: 45,
    medium: 72,
    high: 88
  };

  async function compressImage(img, options) {
    const {
      originalSize = 0,
      originalMime = 'image/jpeg',
      outputFormat = 'original',
      quality = 80, // 1..100
      targetWidth = null,
      targetHeight = null,
      scalePercent = 100,
      rotation = 0,
      targetBytes = null // number in bytes or null
    } = options;

    const { canvasToBlob } = PixShrink.utils;
    const { computeTargetDimensions, renderTransformedCanvas } = PixShrink.imageResizer;
    const { resolveOutputMime, supportsTransparency } = PixShrink.imageConverter;

    const mime = resolveOutputMime(outputFormat, originalMime);
    const bg = supportsTransparency(mime) ? null : '#ffffff';

    const dims = computeTargetDimensions({
      naturalWidth: img.naturalWidth || img.width,
      naturalHeight: img.naturalHeight || img.height,
      rotation,
      targetWidth,
      targetHeight,
      scalePercent
    });

    let currentW = dims.width;
    let currentH = dims.height;

    const encodeAt = async (w, h, q01) => {
      const canvas = renderTransformedCanvas(img, {
        width: w,
        height: h,
        rotation,
        backgroundColor: bg
      });
      const blob = await canvasToBlob(canvas, mime, q01);
      return { blob, width: w, height: h };
    };

    // Standard quality mode (no target file size)
    if (!targetBytes || targetBytes <= 0) {
      const q01 = Math.max(0.05, Math.min(1, quality / 100));
      const res = await encodeAt(currentW, currentH, q01);
      return {
        blob: res.blob,
        mime,
        width: res.width,
        height: res.height,
        usedQuality: Math.round(q01 * 100),
        targetHit: true,
        note:
          res.blob.size > originalSize && mime === 'image/png'
            ? t('comp.notePngLossless', null, 'PNG is lossless; try WEBP or JPG for smaller file size.')
            : ''
      };
    }

    // Target file-size mode
    const isLossy = mime === 'image/jpeg' || mime === 'image/webp';
    let bestResult = null;

    if (isLossy) {
      // Binary search quality between 0.10 and 0.96
      let low = 0.1;
      let high = 0.96;
      let bestQ = 0.5;

      for (let i = 0; i < 7; i++) {
        const mid = (low + high) / 2;
        const attempt = await encodeAt(currentW, currentH, mid);
        if (attempt.blob.size <= targetBytes) {
          bestResult = attempt;
          bestQ = mid;
          low = mid;
        } else {
          high = mid;
        }
      }

      if (bestResult) {
        return {
          blob: bestResult.blob,
          mime,
          width: bestResult.width,
          height: bestResult.height,
          usedQuality: Math.round(bestQ * 100),
          targetHit: true,
          note: ''
        };
      }

      // If even quality 0.10 is above targetBytes, progressively downscale dimensions
      let scale = 0.85;
      for (let step = 0; step < 8; step++) {
        const nextW = Math.max(64, Math.round(currentW * scale));
        const nextH = Math.max(64, Math.round(currentH * scale));
        const attempt = await encodeAt(nextW, nextH, 0.55);
        bestResult = attempt;
        if (attempt.blob.size <= targetBytes) {
          return {
            blob: attempt.blob,
            mime,
            width: attempt.width,
            height: attempt.height,
            usedQuality: 55,
            targetHit: true,
            note: t(
              'comp.noteResizedTarget',
              { w: attempt.width, h: attempt.height },
              `Resized to ${attempt.width}×${attempt.height} to meet target size.`
            )
          };
        }
        scale *= 0.78;
        if (nextW <= 64 && nextH <= 64) break;
      }

      return {
        blob: bestResult.blob,
        mime,
        width: bestResult.width,
        height: bestResult.height,
        usedQuality: 55,
        targetHit: bestResult.blob.size <= targetBytes,
        note:
          bestResult.blob.size > targetBytes
            ? t('comp.noteSmallestPractical', null, 'Target size is very small; produced smallest practical output.')
            : ''
      };
    }

    // PNG lossless target-size fallback via dimension scaling
    let attempt = await encodeAt(currentW, currentH, 1);
    if (attempt.blob.size <= targetBytes) {
      return {
        blob: attempt.blob,
        mime,
        width: attempt.width,
        height: attempt.height,
        usedQuality: 100,
        targetHit: true,
        note: ''
      };
    }

    let scale = 0.82;
    for (let step = 0; step < 8; step++) {
      const nextW = Math.max(64, Math.round(currentW * scale));
      const nextH = Math.max(64, Math.round(currentH * scale));
      attempt = await encodeAt(nextW, nextH, 1);
      if (attempt.blob.size <= targetBytes) {
        return {
          blob: attempt.blob,
          mime,
          width: attempt.width,
          height: attempt.height,
          usedQuality: 100,
          targetHit: true,
          note: t(
            'comp.notePngResizedTarget',
            { w: attempt.width, h: attempt.height },
            `PNG resized to ${attempt.width}×${attempt.height} to meet target size.`
          )
        };
      }
      scale *= 0.78;
      if (nextW <= 64 && nextH <= 64) break;
    }

    return {
      blob: attempt.blob,
      mime,
      width: attempt.width,
      height: attempt.height,
      usedQuality: 100,
      targetHit: false,
      note: t(
        'comp.notePngTargetFail',
        null,
        'Lossless PNG could not reach target size; switch to WEBP or JPG for smaller output.'
      )
    };
  }

  PixShrink.imageCompressor = {
    QUALITY_PRESETS,
    compressImage
  };
})(window);
