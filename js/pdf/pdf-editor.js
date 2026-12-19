/* ==========================================================================
   PixShrink PDF Annotation Editor & Overlay Engine
   ========================================================================== */
(function (global) {
  'use strict';

  const PixShrink = (global.PixShrink = global.PixShrink || {});

  function hexToRgb01(hex) {
    const clean = String(hex || '#000000').replace('#', '');
    const full =
      clean.length === 3
        ? clean
            .split('')
            .map((c) => c + c)
            .join('')
        : clean.padEnd(6, '0');
    const num = parseInt(full, 16);
    return {
      r: ((num >> 16) & 255) / 255,
      g: ((num >> 8) & 255) / 255,
      b: (num & 255) / 255
    };
  }

  function renderAnnotationsOverlay(canvas, annotations, selectedId = null, imageCache = new Map()) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    (annotations || []).forEach((ann) => {
      ctx.save();
      const isSelected = ann.id === selectedId;

      if (ann.type === 'text' || ann.type === 'date') {
        const fontSize = Math.max(10, Math.round((ann.fontSize || 16) * (w / 600)));
        ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = ann.color || '#0f172a';
        ctx.textBaseline = 'top';
        const x = ann.x * w;
        const y = ann.y * h;
        ctx.fillText(ann.text || '', x, y);

        if (isSelected) {
          const metrics = ctx.measureText(ann.text || '');
          ctx.strokeStyle = '#4f46e5';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(x - 4, y - 4, metrics.width + 8, fontSize + 8);
        }
      } else if (ann.type === 'highlight') {
        const x = Math.min(ann.x, ann.x + ann.w) * w;
        const y = Math.min(ann.y, ann.y + ann.h) * h;
        const rw = Math.abs(ann.w) * w;
        const rh = Math.abs(ann.h) * h;
        ctx.fillStyle = ann.color || '#fde047';
        ctx.globalAlpha = 0.38;
        ctx.fillRect(x, y, rw, rh);
        ctx.globalAlpha = 1;
        if (isSelected) {
          ctx.strokeStyle = '#4f46e5';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(x, y, rw, rh);
        }
      } else if (ann.type === 'rect') {
        const x = Math.min(ann.x, ann.x + ann.w) * w;
        const y = Math.min(ann.y, ann.y + ann.h) * h;
        const rw = Math.abs(ann.w) * w;
        const rh = Math.abs(ann.h) * h;
        ctx.strokeStyle = ann.color || '#4f46e5';
        ctx.lineWidth = Math.max(1.5, (ann.strokeWidth || 2) * (w / 600));
        ctx.strokeRect(x, y, rw, rh);
        if (isSelected) {
          ctx.strokeStyle = '#0f172a';
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(x - 3, y - 3, rw + 6, rh + 6);
        }
      } else if (ann.type === 'circle') {
        const x = Math.min(ann.x, ann.x + ann.w) * w;
        const y = Math.min(ann.y, ann.y + ann.h) * h;
        const rw = Math.abs(ann.w) * w;
        const rh = Math.abs(ann.h) * h;
        ctx.strokeStyle = ann.color || '#4f46e5';
        ctx.lineWidth = Math.max(1.5, (ann.strokeWidth || 2) * (w / 600));
        ctx.beginPath();
        ctx.ellipse(x + rw / 2, y + rh / 2, Math.max(1, rw / 2), Math.max(1, rh / 2), 0, 0, Math.PI * 2);
        ctx.stroke();
        if (isSelected) {
          ctx.strokeStyle = '#0f172a';
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(x - 3, y - 3, rw + 6, rh + 6);
        }
      } else if (ann.type === 'line') {
        ctx.strokeStyle = ann.color || '#ef4444';
        ctx.lineWidth = Math.max(1.5, (ann.strokeWidth || 2.5) * (w / 600));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ann.x * w, ann.y * h);
        ctx.lineTo((ann.x + ann.w) * w, (ann.y + ann.h) * h);
        ctx.stroke();
      } else if (ann.type === 'draw') {
        if (ann.points && ann.points.length > 1) {
          ctx.strokeStyle = ann.color || '#ef4444';
          ctx.lineWidth = Math.max(1.5, (ann.strokeWidth || 2.5) * (w / 600));
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(ann.points[0].x * w, ann.points[0].y * h);
          for (let i = 1; i < ann.points.length; i++) {
            ctx.lineTo(ann.points[i].x * w, ann.points[i].y * h);
          }
          ctx.stroke();
        }
      } else if (ann.type === 'image' || ann.type === 'signature') {
        const img = imageCache.get(ann.imageKey);
        const x = ann.x * w;
        const y = ann.y * h;
        const rw = ann.w * w;
        const rh = ann.h * h;
        if (img) {
          ctx.drawImage(img, x, y, rw, rh);
        }
        if (isSelected) {
          ctx.strokeStyle = '#4f46e5';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(x - 2, y - 2, rw + 4, rh + 4);
        }
      }

      ctx.restore();
    });
  }

  function getAnnotationBounds(ann, canvasW, canvasH) {
    if (ann.type === 'text' || ann.type === 'date') {
      const fSize = Math.max(10, Math.round((ann.fontSize || 16) * (canvasW / 600)));
      const estW = Math.max(40, (ann.text || '').length * fSize * 0.58);
      return { x: ann.x * canvasW, y: ann.y * canvasH, w: estW, h: fSize * 1.2 };
    }
    if (ann.type === 'draw' && ann.points && ann.points.length) {
      let minX = 1, maxX = 0, minY = 1, maxY = 0;
      ann.points.forEach((p) => {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      });
      return {
        x: minX * canvasW - 6,
        y: minY * canvasH - 6,
        w: (maxX - minX) * canvasW + 12,
        h: (maxY - minY) * canvasH + 12
      };
    }
    const x = Math.min(ann.x, ann.x + (ann.w || 0)) * canvasW;
    const y = Math.min(ann.y, ann.y + (ann.h || 0)) * canvasH;
    const w = Math.max(16, Math.abs(ann.w || 0.1) * canvasW);
    const h = Math.max(16, Math.abs(ann.h || 0.1) * canvasH);
    return { x, y, w, h };
  }

  function hitTestAnnotations(annotations, px, py, canvasW, canvasH) {
    for (let i = annotations.length - 1; i >= 0; i--) {
      const b = getAnnotationBounds(annotations[i], canvasW, canvasH);
      if (px >= b.x - 6 && px <= b.x + b.w + 6 && py >= b.y - 6 && py <= b.y + b.h + 6) {
        return annotations[i];
      }
    }
    return null;
  }

  function moveAnnotation(ann, dxNorm, dyNorm) {
    if (ann.type === 'draw' && ann.points) {
      ann.points = ann.points.map((p) => ({ x: p.x + dxNorm, y: p.y + dyNorm }));
    } else {
      ann.x += dxNorm;
      ann.y += dyNorm;
    }
  }

  function visualToPdf(nx, ny, pdfW, pdfH, rot) {
    const r = ((rot % 360) + 360) % 360;
    if (r === 90) return { x: ny * pdfW, y: nx * pdfH };
    if (r === 180) return { x: (1 - nx) * pdfW, y: ny * pdfH };
    if (r === 270) return { x: (1 - ny) * pdfW, y: (1 - nx) * pdfH };
    return { x: nx * pdfW, y: (1 - ny) * pdfH };
  }

  async function bakeAnnotationsToPdfPage(outDoc, pdfPage, pageModel, imageDataUrlLookup) {
    const { rgb, degrees, StandardFonts } = global.PDFLib;
    const { width: pdfW, height: pdfH } = pdfPage.getSize();
    const rot = (((pdfPage.getRotation().angle || 0) % 360) + 360) % 360;
    const visW = rot === 90 || rot === 270 ? pdfH : pdfW;
    const visH = rot === 90 || rot === 270 ? pdfW : pdfH;
    const font = await outDoc.embedFont(StandardFonts.HelveticaBold);

    for (const ann of pageModel.annotations || []) {
      const c = hexToRgb01(ann.color || '#0f172a');
      const pdfColor = rgb(c.r, c.g, c.b);

      if (ann.type === 'text' || ann.type === 'date') {
        const fontSize = Math.max(8, (ann.fontSize || 16) * (visW / 600));
        const pt = visualToPdf(ann.x, ann.y + (fontSize / visH) * 0.85, pdfW, pdfH, rot);
        pdfPage.drawText(ann.text || '', {
          x: pt.x,
          y: pt.y,
          size: fontSize,
          font,
          color: pdfColor,
          rotate: degrees(rot ? -rot : 0)
        });
      } else if (ann.type === 'highlight' || ann.type === 'rect') {
        const x1 = Math.min(ann.x, ann.x + ann.w);
        const y1 = Math.min(ann.y, ann.y + ann.h);
        const x2 = x1 + Math.abs(ann.w);
        const y2 = y1 + Math.abs(ann.h);
        const p1 = visualToPdf(x1, y2, pdfW, pdfH, rot);
        const p2 = visualToPdf(x2, y1, pdfW, pdfH, rot);
        const rx = Math.min(p1.x, p2.x);
        const ry = Math.min(p1.y, p2.y);
        const rw = Math.abs(p2.x - p1.x);
        const rh = Math.abs(p2.y - p1.y);

        if (ann.type === 'highlight') {
          pdfPage.drawRectangle({
            x: rx,
            y: ry,
            width: rw,
            height: rh,
            color: pdfColor,
            opacity: 0.35
          });
        } else {
          pdfPage.drawRectangle({
            x: rx,
            y: ry,
            width: rw,
            height: rh,
            borderColor: pdfColor,
            borderWidth: Math.max(1, (ann.strokeWidth || 2) * (visW / 600))
          });
        }
      } else if (ann.type === 'circle') {
        const cxN = ann.x + ann.w / 2;
        const cyN = ann.y + ann.h / 2;
        const center = visualToPdf(cxN, cyN, pdfW, pdfH, rot);
        const rx = (Math.abs(ann.w) * visW) / 2;
        const ry = (Math.abs(ann.h) * visH) / 2;
        pdfPage.drawEllipse({
          x: center.x,
          y: center.y,
          xScale: rot === 90 || rot === 270 ? ry : rx,
          yScale: rot === 90 || rot === 270 ? rx : ry,
          borderColor: pdfColor,
          borderWidth: Math.max(1, (ann.strokeWidth || 2) * (visW / 600))
        });
      } else if (ann.type === 'line') {
        const p1 = visualToPdf(ann.x, ann.y, pdfW, pdfH, rot);
        const p2 = visualToPdf(ann.x + ann.w, ann.y + ann.h, pdfW, pdfH, rot);
        pdfPage.drawLine({
          start: p1,
          end: p2,
          color: pdfColor,
          thickness: Math.max(1, (ann.strokeWidth || 2.5) * (visW / 600))
        });
      } else if (ann.type === 'draw' && ann.points && ann.points.length > 1) {
        const thickness = Math.max(1, (ann.strokeWidth || 2.5) * (visW / 600));
        for (let i = 1; i < ann.points.length; i++) {
          const p1 = visualToPdf(ann.points[i - 1].x, ann.points[i - 1].y, pdfW, pdfH, rot);
          const p2 = visualToPdf(ann.points[i].x, ann.points[i].y, pdfW, pdfH, rot);
          pdfPage.drawLine({ start: p1, end: p2, color: pdfColor, thickness });
        }
      } else if ((ann.type === 'image' || ann.type === 'signature') && ann.imageKey) {
        const dataUrl = imageDataUrlLookup.get(ann.imageKey);
        if (!dataUrl) continue;
        const isPng = dataUrl.startsWith('data:image/png');
        const embedded = isPng
          ? await outDoc.embedPng(dataUrl)
          : await outDoc.embedJpg(dataUrl);

        const drawW = ann.w * visW;
        const drawH = ann.h * visH;
        const anchor = visualToPdf(ann.x, ann.y + ann.h, pdfW, pdfH, rot);
        pdfPage.drawImage(embedded, {
          x: anchor.x,
          y: anchor.y,
          width: drawW,
          height: drawH,
          rotate: degrees(rot ? -rot : 0)
        });
      }
    }
  }

  PixShrink.pdfEditor = {
    renderAnnotationsOverlay,
    hitTestAnnotations,
    moveAnnotation,
    bakeAnnotationsToPdfPage
  };
})(window);
