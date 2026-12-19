/* ==========================================================================
   PixShrink Core Utilities
   Shared helpers for formatting, validation, URL memory cleanup, and downloads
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

  const objectUrls = new Set();

  const SUPPORTED_IMAGE_EXTS = new Set([
    'jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'svg', 'ico'
  ]);

  const SUPPORTED_IMAGE_MIMES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/bmp',
    'image/avif',
    'image/svg+xml',
    'image/x-icon',
    'image/vnd.microsoft.icon'
  ]);

  function uid(prefix = 'px') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function formatBytes(bytes, decimals = 2) {
    if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
    if (bytes === 0) return '0 B';
    const k = 1024;
    const dm = Math.max(0, decimals);
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
    const val = bytes / Math.pow(k, i);
    return `${val.toFixed(i === 0 ? 0 : dm)} ${sizes[i]}`;
  }

  function calcSavings(originalBytes, finalBytes) {
    if (!originalBytes || originalBytes <= 0) {
      return { savedBytes: 0, percent: 0, increased: false };
    }
    const diff = originalBytes - finalBytes;
    const pct = (diff / originalBytes) * 100;
    return {
      savedBytes: diff,
      percent: pct,
      increased: diff < 0
    };
  }

  function getFileExtension(filename) {
    const idx = String(filename || '').lastIndexOf('.');
    return idx > -1 ? filename.slice(idx + 1).toLowerCase() : '';
  }

  function getBaseName(filename) {
    const str = String(filename || 'file');
    const idx = str.lastIndexOf('.');
    return idx > 0 ? str.slice(0, idx) : str;
  }

  function sanitizeFilename(name, fallback = 'pixshrink-output') {
    const cleaned = String(name || '')
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned || fallback;
  }

  function mimeToExt(mime) {
    switch (mime) {
      case 'image/jpeg':
        return 'jpg';
      case 'image/png':
        return 'png';
      case 'image/webp':
        return 'webp';
      case 'application/pdf':
        return 'pdf';
      default:
        return 'bin';
    }
  }

  function buildOutputFilename(baseName, mime, suffix = '') {
    const cleanBase = sanitizeFilename(getBaseName(baseName), 'image');
    const ext = mimeToExt(mime);
    return `${cleanBase}${suffix}.${ext}`;
  }

  function validateImageFile(file, maxBytes = 100 * 1024 * 1024) {
    if (!file) return { valid: false, error: t('err.noFile', null, 'No file provided.') };
    const ext = getFileExtension(file.name);
    const isMimeOk = file.type && (file.type.startsWith('image/') || SUPPORTED_IMAGE_MIMES.has(file.type));
    const isExtOk = SUPPORTED_IMAGE_EXTS.has(ext);

    if (!isMimeOk && !isExtOk) {
      return {
        valid: false,
        error: t('err.unsupportedImg', { name: file.name }, `"${file.name}" is not a supported image format (JPG, PNG, WEBP, GIF, BMP, AVIF, SVG).`)
      };
    }
    if (file.size === 0) {
      return { valid: false, error: t('err.emptyFile', { name: file.name }, `"${file.name}" is empty (0 bytes).`) };
    }
    if (file.size > maxBytes) {
      return {
        valid: false,
        error: t('err.imgTooLarge', { name: file.name, limit: formatBytes(maxBytes, 0) }, `"${file.name}" exceeds the ${formatBytes(maxBytes, 0)} per-file limit.`)
      };
    }
    return { valid: true };
  }

  function validatePdfFile(file, maxBytes = 150 * 1024 * 1024) {
    if (!file) return { valid: false, error: t('err.noFile', null, 'No file provided.') };
    const ext = getFileExtension(file.name);
    if (file.type !== 'application/pdf' && ext !== 'pdf') {
      return { valid: false, error: t('err.invalidPdf', { name: file.name }, `"${file.name}" is not a valid PDF document.`) };
    }
    if (file.size === 0) {
      return { valid: false, error: t('err.emptyFile', { name: file.name }, `"${file.name}" is empty (0 bytes).`) };
    }
    if (file.size > maxBytes) {
      return {
        valid: false,
        error: t('err.pdfTooLarge', { name: file.name, limit: formatBytes(maxBytes, 0) }, `"${file.name}" exceeds the ${formatBytes(maxBytes, 0)} PDF size limit.`)
      };
    }
    return { valid: true };
  }

  function createTrackedUrl(blobOrFile) {
    const url = URL.createObjectURL(blobOrFile);
    objectUrls.add(url);
    return url;
  }

  function revokeTrackedUrl(url) {
    if (url && objectUrls.has(url)) {
      URL.revokeObjectURL(url);
      objectUrls.delete(url);
    } else if (url && url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch (_) {}
    }
  }

  function revokeAllTrackedUrls() {
    objectUrls.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch (_) {}
    });
    objectUrls.clear();
  }

  global.addEventListener('pagehide', revokeAllTrackedUrls);

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = createTrackedUrl(file);
      const img = new Image();
      img.onload = () => {
        resolve({ img, url, width: img.naturalWidth, height: img.naturalHeight });
      };
      img.onerror = () => {
        revokeTrackedUrl(url);
        reject(new Error(t('err.decodeImg', { name: file.name }, `Could not decode "${file.name}". The file may be corrupted or unsupported.`)));
      };
      img.src = url;
    });
  }

  function loadImageFromUrl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(t('err.loadImgResource', null, 'Failed to load image resource.')));
      img.src = src;
    });
  }

  function canvasToBlob(canvas, mime = 'image/jpeg', quality = 0.85) {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error(t('err.encodeCanvas', null, 'Browser failed to encode canvas output.')));
              return;
            }
            resolve(blob);
          },
          mime,
          quality
        );
      } catch (err) {
        reject(err);
      }
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sanitizeFilename(filename, 'download');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1500);
  }

  async function downloadAsZip(items, zipName = 'pixshrink-images.zip') {
    if (!global.JSZip) {
      throw new Error(t('err.zipUnavailable', null, 'ZIP library is not available in this context.'));
    }
    const zip = new global.JSZip();
    const usedNames = new Map();

    items.forEach(({ blob, filename }) => {
      let safeName = sanitizeFilename(filename, 'image');
      if (usedNames.has(safeName)) {
        const count = usedNames.get(safeName) + 1;
        usedNames.set(safeName, count);
        const ext = getFileExtension(safeName);
        const base = getBaseName(safeName);
        safeName = ext ? `${base}-${count}.${ext}` : `${base}-${count}`;
      } else {
        usedNames.set(safeName, 1);
      }
      zip.file(safeName, blob);
    });

    const content = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    });
    downloadBlob(content, zipName);
  }

  function debounce(fn, wait = 200) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  function clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
  }

  function hasAlphaChannel(img) {
    try {
      const c = document.createElement('canvas');
      const w = Math.min(img.naturalWidth || img.width, 160);
      const h = Math.min(img.naturalHeight || img.height, 160);
      c.width = Math.max(1, w);
      c.height = Math.max(1, h);
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 252) return true;
      }
    } catch (_) {
      return false;
    }
    return false;
  }

  PixShrink.utils = {
    uid,
    formatBytes,
    calcSavings,
    getFileExtension,
    getBaseName,
    sanitizeFilename,
    mimeToExt,
    buildOutputFilename,
    validateImageFile,
    validatePdfFile,
    createTrackedUrl,
    revokeTrackedUrl,
    revokeAllTrackedUrls,
    loadImageFromFile,
    loadImageFromUrl,
    canvasToBlob,
    downloadBlob,
    downloadAsZip,
    debounce,
    clamp,
    hasAlphaChannel
  };
})(window);
