/* ==========================================================================
   PixShrink Reusable Dropzone Component
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  function createDropzone({
    element,
    input,
    multiple = false,
    mode = 'image', // 'image' | 'pdf'
    maxBytes,
    onFiles
  }) {
    if (!element || !input) return null;

    const { validateImageFile, validatePdfFile } = PixShrink.utils;
    const { toast } = PixShrink.ui;

    const handleFileList = (fileList) => {
      const files = Array.from(fileList || []);
      if (!files.length) return;

      const accepted = [];
      const errors = [];

      files.forEach((file) => {
        const res =
          mode === 'pdf'
            ? validatePdfFile(file, maxBytes)
            : validateImageFile(file, maxBytes);
        if (res.valid) {
          accepted.push(file);
        } else {
          errors.push(res.error);
        }
      });

      if (errors.length) {
        const title = PixShrink.i18n ? PixShrink.i18n.t('common.invalidFileSkipped') : 'Invalid file skipped';
        toast.error(title, errors[0]);
      }

      if (accepted.length) {
        onFiles(multiple ? accepted : [accepted[0]]);
      }

      input.value = '';
    };

    element.addEventListener('click', (e) => {
      if (e.target.closest('button, a, input')) {
        if (e.target.matches('[data-browse-trigger]')) {
          input.click();
        }
        return;
      }
      input.click();
    });

    element.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        input.click();
      }
    });

    const triggerBtns = element.querySelectorAll('[data-browse-trigger]');
    triggerBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        input.click();
      });
    });

    input.addEventListener('change', () => {
      handleFileList(input.files);
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      element.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        element.classList.add('drag-over');
      });
    });

    ['dragleave', 'drop'].forEach((evt) => {
      element.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        element.classList.remove('drag-over');
      });
    });

    element.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      if (dt && dt.files && dt.files.length) {
        handleFileList(dt.files);
      }
    });

    return {
      openPicker: () => input.click()
    };
  }

  PixShrink.dropzone = { createDropzone };
})(window);
