/* ==========================================================================
   PixShrink Image Editor & Photo+Info Template Engine
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  const FONT_FAMILIES = {
    sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    cursive: '"Brush Script MT", "Segoe Script", cursive, sans-serif'
  };

  function createDefaultEditorState() {
    const today = new Date().toISOString().slice(0, 10);
    return {
      rotation: 0,
      flipH: false,
      flipV: false,
      borderThickness: 0,
      borderColor: '#0f172a',
      borderStyle: 'solid', // solid | dashed | double
      bgColor: '#ffffff',
      // Freeform overlay text / name / date
      overlays: [], // { id, kind: 'text'|'name'|'date', text, xPct, yPct, fontSize, color, bold, italic, align, fontFamily }
      // Photo + Info Template mode
      template: 'none', // none | photo-name | photo-signature | photo-date | photo-name-date | photo-signature-date
      templateName: 'Alex Morgan',
      templateDate: today,
      templatePhotoPos: 'top', // top | bottom | left | right
      templateTextPos: 'bottom', // bottom | top
      templateFontSize: 28,
      templateFontStyle: 'sans',
      templateTextColor: '#0f172a',
      templateInfoHeightPct: 22
    };
  }

  function renderRotatedFlippedPhoto(img, rotation, flipH, flipV) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const norm = ((rotation % 360) + 360) % 360;
    const swapped = norm === 90 || norm === 270;
    const w = swapped ? ih : iw;
    const h = swapped ? iw : ih;

    const c = document.createElement('canvas');
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((norm * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
    ctx.restore();
    return c;
  }

  function drawBorder(ctx, width, height, thickness, color, style) {
    if (!thickness || thickness <= 0) return;
    ctx.save();
    ctx.strokeStyle = color || '#0f172a';
    if (style === 'dashed') {
      ctx.setLineDash([thickness * 2.2, thickness * 1.4]);
      ctx.lineWidth = thickness;
      ctx.strokeRect(thickness / 2, thickness / 2, width - thickness, height - thickness);
    } else if (style === 'double') {
      const outerW = Math.max(2, thickness * 0.42);
      const innerW = Math.max(1, thickness * 0.24);
      ctx.lineWidth = outerW;
      ctx.strokeRect(outerW / 2, outerW / 2, width - outerW, height - outerW);
      const inset = thickness * 0.68;
      ctx.lineWidth = innerW;
      ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
    } else {
      ctx.lineWidth = thickness;
      ctx.strokeRect(thickness / 2, thickness / 2, width - thickness, height - thickness);
    }
    ctx.restore();
  }

  function renderEditedCanvas(img, state, signatureImg = null) {
    const transformed = renderRotatedFlippedPhoto(img, state.rotation, state.flipH, state.flipV);
    const pw = transformed.width;
    const ph = transformed.height;
    const border = Math.max(0, Number(state.borderThickness) || 0);

    // Scale base so very tiny or huge images have clean UI font proportions
    const refDim = Math.max(pw, ph);
    const uiScale = Math.max(0.6, refDim / 800);

    const hasTemplate = state.template && state.template !== 'none';
    const isSideLayout = hasTemplate && (state.templatePhotoPos === 'left' || state.templatePhotoPos === 'right');

    let infoBandW = 0;
    let infoBandH = 0;
    if (hasTemplate) {
      if (isSideLayout) {
        infoBandW = Math.round(pw * 0.42);
      } else {
        infoBandH = Math.max(Math.round(80 * uiScale), Math.round(ph * (state.templateInfoHeightPct / 100)));
      }
    }

    const totalW = pw + infoBandW + border * 2;
    const totalH = ph + infoBandH + border * 2;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(totalW));
    canvas.height = Math.max(1, Math.round(totalH));
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = state.bgColor || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Compute photo box & info box
    let photoX = border;
    let photoY = border;
    let infoX = border;
    let infoY = border;
    let infoW = pw;
    let infoH = infoBandH;

    if (hasTemplate) {
      if (state.templatePhotoPos === 'bottom') {
        infoY = border;
        photoY = border + infoBandH;
      } else if (state.templatePhotoPos === 'left') {
        photoX = border;
        infoX = border + pw;
        infoW = infoBandW;
        infoH = ph;
      } else if (state.templatePhotoPos === 'right') {
        infoX = border;
        photoX = border + infoBandW;
        infoW = infoBandW;
        infoH = ph;
      } else {
        // top
        photoY = border;
        infoY = border + ph;
      }
    }

    ctx.drawImage(transformed, photoX, photoY);

    // Draw Photo + Info template band
    if (hasTemplate) {
      ctx.save();
      ctx.fillStyle = state.bgColor || '#ffffff';
      ctx.fillRect(infoX, infoY, infoW, infoH);

      // Subtle divider between photo & info
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = Math.max(1, uiScale);
      ctx.beginPath();
      if (isSideLayout) {
        const lineX = state.templatePhotoPos === 'left' ? infoX : infoX + infoW;
        ctx.moveTo(lineX, infoY);
        ctx.lineTo(lineX, infoY + infoH);
      } else {
        const lineY = state.templatePhotoPos === 'bottom' ? infoY + infoH : infoY;
        ctx.moveTo(infoX, lineY);
        ctx.lineTo(infoX + infoW, lineY);
      }
      ctx.stroke();

      const fontSize = Math.round((state.templateFontSize || 28) * uiScale);
      const fontCss = FONT_FAMILIES[state.templateFontStyle] || FONT_FAMILIES.sans;
      ctx.fillStyle = state.templateTextColor || '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const centerX = infoX + infoW / 2;
      const centerY = infoY + infoH / 2;
      const includesName = state.template === 'photo-name' || state.template === 'photo-name-date';
      const includesSig = state.template === 'photo-signature' || state.template === 'photo-signature-date';
      const includesDate = state.template === 'photo-date' || state.template === 'photo-name-date' || state.template === 'photo-signature-date';

      if (includesSig && signatureImg) {
        const maxSigW = infoW * 0.72;
        const maxSigH = includesDate ? infoH * 0.52 : infoH * 0.68;
        const sRatio = Math.min(maxSigW / signatureImg.width, maxSigH / signatureImg.height);
        const drawW = signatureImg.width * sRatio;
        const drawH = signatureImg.height * sRatio;
        const sigY = includesDate ? infoY + infoH * 0.12 : centerY - drawH / 2;
        ctx.drawImage(signatureImg, centerX - drawW / 2, sigY, drawW, drawH);

        if (includesDate && state.templateDate) {
          ctx.font = `600 ${Math.round(fontSize * 0.78)}px ${fontCss}`;
          ctx.fillText(`Date: ${state.templateDate}`, centerX, infoY + infoH * 0.8);
        }
      } else {
        const lines = [];
        if (includesName && state.templateName) lines.push(state.templateName);
        if (includesSig && !signatureImg) lines.push('(Signature)');
        if (includesDate && state.templateDate) lines.push(`Date: ${state.templateDate}`);

        const lineGap = fontSize * 1.35;
        const startY = centerY - ((lines.length - 1) * lineGap) / 2;
        lines.forEach((line, idx) => {
          const weight = idx === 0 && includesName ? '700' : '600';
          const sz = idx === 1 && lines.length > 1 ? Math.round(fontSize * 0.84) : fontSize;
          ctx.font = `${weight} ${sz}px ${fontCss}`;
          ctx.fillText(line, centerX, startY + idx * lineGap, infoW * 0.9);
        });
      }
      ctx.restore();
    }

    // Draw Freeform Overlays (Text, Name, Date) relative to the photo area
    (state.overlays || []).forEach((ov) => {
      if (!ov.text) return;
      ctx.save();
      const fSize = Math.round((ov.fontSize || 32) * uiScale);
      const styleStr = `${ov.italic ? 'italic ' : ''}${ov.bold ? 'bold ' : ''}${fSize}px ${FONT_FAMILIES[ov.fontFamily] || FONT_FAMILIES.sans}`;
      ctx.font = styleStr;
      ctx.fillStyle = ov.color || '#ffffff';
      ctx.textAlign = ov.align || 'center';
      ctx.textBaseline = 'middle';

      // Subtle shadow so text stays legible on photos
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = Math.max(2, fSize * 0.12);
      ctx.shadowOffsetY = Math.max(1, fSize * 0.04);

      const x = photoX + (ov.xPct / 100) * pw;
      const y = photoY + (ov.yPct / 100) * ph;
      ctx.fillText(ov.text, x, y);
      ctx.restore();
    });

    // Outer Border
    drawBorder(ctx, canvas.width, canvas.height, border, state.borderColor, state.borderStyle);
    return canvas;
  }

  PixShrink.imageEditor = {
    createDefaultEditorState,
    renderEditedCanvas
  };
})(window);
