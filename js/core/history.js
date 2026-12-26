/* ==========================================================================
   PixShrink Activity History Store
   Lightweight metadata in localStorage, processed files in IndexedDB.

   Nothing is ever uploaded: every record is created locally by a real,
   completed tool operation on this device.
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  const LS_KEY = 'pixshrink-history-v1';
  const DB_NAME = 'pixshrink-history-db';
  const DB_VERSION = 1;
  const STORE_NAME = 'files';
  const MAX_RECORDS = 100;

  const ALLOWED_CATEGORIES = ['compression', 'editing', 'cropping', 'resizing', 'conversion'];
  const ALLOWED_STATUSES = ['completed', 'processing', 'failed'];

  // Operation label shown in history + where "Open Tool" takes the user.
  // hrefs are written relative to the site root; resolveToolHref() prefixes
  // "../" when the current page already lives inside pages/.
  const TOOLS = {
    compressor: { label: 'Photo Compression', href: 'pages/compressor.html' },
    passport: { la
      bel: 'Passport Photo Creation', href: 'pages/passport.html' },
    cropper: { label: 'Image Cropping', href: 'pages/cropper.html' },

  
    editor: { label: 'Image Editing', href: 'pages/editor.html' },
    pdfEditor: { label: 'PDF Editing', href: 'pages/pdf-editor.html' },
    pdfCompress: { label: 'PDF Compression', href: 'pages/pdf-editor.html#compress' },
    pdfMerge: { label: 'PDF Merging', href: 'pages/pdf-editor.html#merge' },
    pdfSplit: { label: 'PDF Splitting', href: 'pages/pdf-editor.html#split' },
    pdfExtract: { label: 'PDF Page Extraction', href: 'pages/pdf-editor.html#split' }
  };

  const TOOL_CATEGORIES = {
    compressor: ['compression'],
    passport: ['editing', 'resizing'],
    cropper: ['cropping'],
    editor: ['editing'],
    pdfEditor: ['editing'],
    pdfCompress: ['compression'],
    pdfMerge: ['editing'],
    pdfSplit: ['editing'],
    pdfExtract: ['editing']
  };

  let cache = null; // null = not loaded yet
  const listeners = new Set();

  function uid(prefix) {
    const p = prefix || 'act';
    return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function cleanText(value, maxLen) {
    const s = String(value == null ? '' : value).replace(/[/\\]+/g, ' ').replace(/\s+/g, ' ').trim();
    return maxLen ? s.slice(0, maxLen) : s;
  }

  function cleanNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
  }

  function cleanDims(value) {
    if (!value || !Number.isFinite(Number(value.w)) || !Number.isFinite(Number(value.h))) return null;
    const w = Math.round(Number(value.w));
    const h = Math.round(Number(value.h));
    return w > 0 && h > 0 ? { w, h } : null;
  }

  function cleanFormat(value) {
    const s = cleanText(value, 12).replace(/^\./, '').toUpperCase();
    return s || '';
  }

  function normaliseCategories(entry) {
    let cats = [];
    if (Array.isArray(entry.categories)) cats = entry.categories.slice();
    else if (TOOL_CATEGORIES[entry.toolId]) cats = TOOL_CATEGORIES[entry.toolId].slice();
    cats = cats.map((c) => String(c).toLowerCase()).filter((c) => ALLOWED_CATEGORIES.includes(c));
    return Array.from(new Set(cats));
  }

  function normalise(entry) {
    const e = entry || {};
    const toolMeta = TOOLS[e.toolId] || null;
    const outputFormat = cleanFormat(e.outputFormat);
    const originalFormat = cleanFormat(e.originalFormat);
    const inferredKind =
      e.kind === 'pdf' || e.kind === 'photo'
        ? e.kind
        : outputFormat === 'PDF' || originalFormat === 'PDF' || (e.toolId || '').startsWith('pdf')
          ? 'pdf'
          : 'photo';

    const fileName = cleanText(e.fileName, 220) || 'pixshrink-output';
    let status = String(e.status || 'completed').toLowerCase();
    if (!ALLOWED_STATUSES.includes(status)) status = 'completed';

    return {
      id: e.id || uid('act'),
      // User-renamable activity title; defaults to the output filename.
      label: cleanText(e.label, 220) || fileName,
      fileName,
      originalName: cleanText(e.originalName, 260),
      kind: inferredKind,
      toolId: e.toolId || '',
      tool: cleanText(e.tool, 80) || (toolMeta ? toolMeta.label : 'PixShrink Tool'),
      categories: normaliseCategories(e),
      status,
      timestamp: e.timestamp && !isNaN(new Date(e.timestamp).getTime()) ? new Date(e.timestamp).toISOString() : new Date().toISOString(),
      originalSize: cleanNumber(e.originalSize),
      finalSize: cleanNumber(e.finalSize),
      originalFormat,
      outputFormat,
      originalDims: cleanDims(e.originalDims),
      finalDims: cleanDims(e.finalDims),
      details: cleanText(e.details, 500),
      pageCount: cleanNumber(e.pageCount),
      hasFile: Boolean(e.hasFile)
    };
  }

  /* ----------------------------- Metadata (localStorage) ----------------------------- */

  function loadFromStorage() {
    if (cache) return cache;
    cache = [];
    try {
      const raw = global.localStorage && global.localStorage.getItem(LS_KEY);
      if (!raw) return cache;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        cache = parsed
          .filter((r) => r && r.id)
          .map((r) => normalise(r))
          .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      }
    } catch (_) {
      cache = [];
    }
    return cache;
  }

  function saveToStorage() {
    const list = loadFromStorage();
    try {
      if (global.localStorage) global.localStorage.setItem(LS_KEY, JSON.stringify(list));
      return true;
    } catch (_) {
      // Quota exceeded: drop the oldest half and retry once (metadata only,
      // the matching IndexedDB files are cleaned up by pruneFiles()).
      try {
        const keep = Math.max(10, Math.floor(list.length / 2));
        const trimmed = list.slice(0, keep);
        const dropped = list.slice(keep);
        if (global.localStorage) global.localStorage.setItem(LS_KEY, JSON.stringify(trimmed));
        cache = trimmed;
        dropped.forEach((rec) => deleteFile(rec.id));
        return true;
      } catch (__) {
        return false;
      }
    }
  }

  function notify() {
    listeners.forEach((fn) => {
      try { fn(list()); } catch (_) {}
    });
    try {
      global.dispatchEvent(new global.CustomEvent('pixshrink-history-changed'));
    } catch (_) {}
  }

  function pruneOverflow() {
    const list = loadFromStorage();
    if (list.length <= MAX_RECORDS) return;
    const removed = list.splice(MAX_RECORDS);
    removed.forEach((rec) => deleteFile(rec.id));
    saveToStorage();
  }

  /* ------------------------------- Files (IndexedDB) ------------------------------- */

  let dbPromise = null;

  const idbAvailable = () => {
    try { return Boolean(global.indexedDB); } catch (_) { return false; }
  };

  function openDB() {
    if (!idbAvailable()) return Promise.reject(new Error('IndexedDB unavailable'));
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = global.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
      }).catch((err) => {
        dbPromise = null;
        throw err;
      });
    }
    return dbPromise;
  }

  function storePut(id, blob) {
    return openDB().then(
      (db) =>
        new Promise((resolve) => {
          try {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).put({ id, blob, savedAt: Date.now() });
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
            tx.onabort = () => resolve(false);
          } catch (_) {
            resolve(false);
          }
        })
    ).catch(() => false);
  }

  function getFileBlob(id) {
    return openDB().then(
      (db) =>
        new Promise((resolve) => {
          try {
            const req = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(id);
            req.onsuccess = () => resolve((req.result && req.result.blob) || null);
            req.onerror = () => resolve(null);
          } catch (_) {
            resolve(null);
          }
        })
    ).catch(() => null);
  }

  function deleteFile(id) {
    return openDB().then(
      (db) =>
        new Promise((resolve) => {
          try {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).delete(id);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          } catch (_) {
            resolve(false);
          }
        })
    ).catch(() => false);
  }

  function clearFiles() {
    return openDB().then(
      (db) =>
        new Promise((resolve) => {
          try {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).clear();
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          } catch (_) {
            resolve(false);
          }
        })
    ).catch(() => false);
  }

  function storedFileIds() {
    return openDB().then(
      (db) =>
        new Promise((resolve) => {
          try {
            const store = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME);
            if (typeof store.getAllKeys === 'function') {
              const req = store.getAllKeys();
              req.onsuccess = () => resolve(new Set(req.result || []));
              req.onerror = () => resolve(new Set());
            } else {
              const req = store.getAll();
              req.onsuccess = () => resolve(new Set((req.result || []).map((r) => r.id)));
              req.onerror = () => resolve(new Set());
            }
          } catch (_) {
            resolve(new Set());
          }
        })
    ).catch(() => new Set());
  }

  /* --------------------------------- Public API --------------------------------- */

  function list() {
    return loadFromStorage().map((r) => ({ ...r }));
  }

  function get(id) {
    const found = loadFromStorage().find((r) => r.id === id);
    return found ? { ...found } : null;
  }

  function upsert(rec) {
    const listRef = loadFromStorage();
    const idx = listRef.findIndex((r) => r.id === rec.id);
    if (idx > -1) listRef.splice(idx, 1);
    listRef.unshift(rec);
    listRef.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    pruneOverflow();
    saveToStorage();
    notify();
  }

  // Record a finished operation. The processed blob (when given) is stored in
  // IndexedDB so it can be re-downloaded later; if storage fails the record
  // is kept with hasFile=false and the UI disables its download action.
  function log(entry, blob) {
    const rec = normalise(entry);
    rec.status = 'completed';
    const finish = () => {
      upsert(rec);
      return { ...rec };
    };
    if (blob && typeof blob.size === 'number') {
      if (rec.finalSize == null) rec.finalSize = blob.size;
      return storePut(rec.id, blob).then((stored) => {
        rec.hasFile = stored;
        return finish();
      });
    }
    rec.hasFile = false;
    return Promise.resolve(finish());
  }

  // Create a "processing" record up-front (used by genuinely long operations
  // such as PDF compression); call update() when it finishes or fails.
  function begin(entry) {
    const rec = normalise(entry);
    rec.status = 'processing';
    rec.hasFile = false;
    upsert(rec);
    return rec.id;
  }

  function update(id, patch, blob) {
    const listRef = loadFromStorage();
    const idx = listRef.findIndex((r) => r.id === id);
    if (idx === -1) return Promise.resolve(null);
    const rec = normalise({ ...listRef[idx], ...(patch || {}), id });
    const finish = () => {
      listRef[idx] = rec;
      listRef.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      saveToStorage();
      notify();
      return { ...rec };
    };
    if (blob && typeof blob.size === 'number' && rec.status === 'completed') {
      if (rec.finalSize == null) rec.finalSize = blob.size;
      return storePut(rec.id, blob).then((stored) => {
        rec.hasFile = stored;
        return finish();
      });
    }
    if (rec.status !== 'completed') rec.hasFile = false;
    return Promise.resolve(finish());
  }

  function rename(id, label) {
    const clean = cleanText(label, 220);
    if (!clean) return null;
    const listRef = loadFromStorage();
    const rec = listRef.find((r) => r.id === id);
    if (!rec) return null;
    rec.label = clean;
    saveToStorage();
    notify();
    return { ...rec };
  }

  function remove(id) {
    const listRef = loadFromStorage();
    const idx = listRef.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    listRef.splice(idx, 1);
    saveToStorage();
    deleteFile(id);
    notify();
    return true;
  }

  function clearAll() {
    cache = [];
    try {
      if (global.localStorage) global.localStorage.removeItem(LS_KEY);
    } catch (_) {}
    clearFiles();
    notify();
  }

  // Reconcile the lightweight hasFile flag with what is really in IndexedDB
  // (e.g. after the browser evicted storage). Returns the set of ids whose
  // files are actually present.
  function checkAvailability() {
    return storedFileIds().then((present) => {
      const listRef = loadFromStorage();
      let changed = false;
      listRef.forEach((rec) => {
        const actual = present.has(rec.id);
        if (rec.hasFile !== actual) {
          rec.hasFile = actual;
          changed = true;
        }
      });
      if (changed) {
        saveToStorage();
        notify();
      }
      return present;
    });
  }

  function resolveToolHref(toolId) {
    const meta = TOOLS[toolId] || TOOLS.compressor;
    const inPages = /\/pages\//.test(global.location && global.location.pathname || '');
    return (inPages ? '../' : '') + meta.href;
  }

  function subscribe(fn) {
    if (typeof fn === 'function') listeners.add(fn);
    return () => listeners.delete(fn);
  }

  // Keep other open tabs in sync.
  try {
    global.addEventListener('storage', (e) => {
      if (e.key === LS_KEY) {
        cache = null;
        notify();
      }
    });
  } catch (_) {}

  PixShrink.history = {
    TOOLS,
    list,
    get,
    log,
    // logFailed must stay "failed": wrap log() which forces completed.
    logFailed(entry) {
      const rec = normalise(entry);
      rec.status = 'failed';
      rec.hasFile = false;
      upsert(rec);
      return Promise.resolve({ ...rec });
    },
    begin,
    update,
    rename,
    remove,
    clearAll,
    getFileBlob,
    checkAvailability,
    resolveToolHref,
    subscribe
  };
})(window);
