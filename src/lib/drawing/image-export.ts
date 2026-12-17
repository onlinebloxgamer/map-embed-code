import { paintPin, pointed } from './marker';
import type { Map } from 'maplibre-gl';
import type { DrawingProject } from './model';
import { createDrawingMap, ATTRIBUTION } from './map';
import { widthAt } from './labels';
import { DrawingRenderer } from './render';
import { LngLatBounds } from 'maplibre-gl';
import { coordinatesOf, distanceFactors } from './geometry';
import { contents, legendRows, type Entry, type Settings } from './export-content';
import distance from '@turf/distance';
export interface ImageOptions {
  o: Settings;
  selected?: string;
  order: string[];
  signal: AbortSignal;
}
function waitIdle(map: Map, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      signal.removeEventListener('abort', abort);
      clearTimeout(timer);
      map.off('idle', idle);
      map.off('render', ready);
      map.off('error', error);
    };
    const ready = () => {
      if (map.loaded() && map.areTilesLoaded() && !map.isMoving()) idle();
    };
    const idle = () => {
      cleanup();
      resolve();
    };
    const error = () => {
      cleanup();
      reject(
        new Error('Some map tiles or assets failed to load. Retry the export when the basemap is available.'),
      );
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(
        new Error(
          'The map did not finish loading within 60 seconds. Try a smaller export or a different style.',
        ),
      );
    }, 60000);
    const abort = () => {
      cleanup();
      reject(signal.reason);
    };
    signal.addEventListener('abort', abort);
    map.on('render', ready);
    map.once('idle', idle);
    map.on('error', error);
    map.triggerRepaint();
  });
}
function wrapped(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (ctx.measureText(`${line} ${word}`).width > width && line) {
      lines.push(line);
      line = '';
    }
    if (ctx.measureText(word).width > width) {
      for (const char of word) {
        if (ctx.measureText(line + char).width > width) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
    } else line += `${line ? ' ' : ''}${word}`;
  }
  if (line) lines.push(line);
  return lines;
}
export function dimensions(source: Map, o: Settings) {
  const { clientWidth: w, clientHeight: h } = source.getContainer();
  const size = Number(o.width),
    custom = o.width === 'custom';
  const width = custom
    ? +o.cw
    : o.orientation === 'portrait'
      ? Math.round(size * (o.format === 'pdf' ? 210 / 297 : 9 / 16))
      : size;
  const height = custom
    ? +o.ch
    : o.orientation === 'view'
      ? Math.round((size * h) / w)
      : o.orientation === 'landscape'
        ? Math.round(size * (o.format === 'pdf' ? 210 / 297 : 9 / 16))
        : size;
  if (
    !w ||
    !h ||
    !(width >= 400 && width <= 3840 && height >= 100 && height <= 3840 && width * height <= 8e6)
  )
    throw Error('Choose a map up to 3840 pixels per side and 8 megapixels in total.');
  return { width, height, scale: Math.min(width / w, height / h) };
}

export function imageSession(source: Map, preview = false) {
  let cache = '',
    map: Map | undefined,
    host: HTMLElement | undefined,
    renderer: DrawingRenderer | undefined;
  function dispose() {
    cache = '';
    renderer?.destroy();
    renderer = undefined;
    map?.remove();
    map = undefined;
    host?.remove();
    host = undefined;
  }
  async function render(project: DrawingProject, { o, selected, order, signal }: ImageOptions) {
    signal.throwIfAborted();
    const { width, height, scale } = dimensions(source, o);
    const ratio = preview ? Math.min(1, 800 / Math.max(width, height)) : 1;
    const { features, items, details } = contents(structuredClone(project), o, selected);
    const key = JSON.stringify([width, height, o.base, o.coverage, o.padding, features.map((f) => f.id)]);
    if (!map || key !== cache) {
      dispose();
      host = document.createElement('div');
      Object.assign(host.style, {
        position: 'fixed',
        left: '-20000px',
        top: '0',
        width: width + 'px',
        height: height + 'px',
        pointerEvents: 'none',
      });
      host.setAttribute('aria-hidden', 'true');
      document.body.append(host);
      const camera = {
        center: source.getCenter().toArray() as [number, number],
        zoom: source.getZoom() + Math.log2(scale),
        bearing: source.getBearing(),
        pitch: source.getPitch(),
      };
      map = createDrawingMap(host, { ...project, viewport: camera }, true, true, !!o.base, ratio);
      if (o.coverage !== 'current') {
        const points = features.flatMap(coordinatesOf);
        const bounds = new LngLatBounds(points[0], points[0]);
        points.forEach((pt) => bounds.extend(pt));
        map.fitBounds(bounds, {
          padding: Math.min(+o.padding, Math.min(width, height) / 3),
          maxZoom: 17,
          bearing: camera.bearing,
          duration: 0,
        });
      }
      await waitIdle(map, signal);
      renderer = new DrawingRenderer(map);
      renderer.draw(
        features
          .filter((f) => f.geometry.type !== 'Point')
          .map((f) => ({
            ...f,
            properties: {
              ...f.properties,
              strokeWidth: widthAt(f.properties, map!.getZoom() - Math.log2(scale)) * scale,
              scaleZoom: undefined,
            },
          })),
      );
      await waitIdle(map, signal);
      if (!preview && (map.getCanvas().width !== width || map.getCanvas().height !== height))
        throw Error('The graphics device reduced the requested size. Choose a smaller resolution.');
      cache = key;
    }
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d');
    if (!ctx) throw Error('Canvas export is unavailable.');
    const font = Math.max(13, width / 75),
      title = o.heading ? o.title.trim() : '';
    ctx.font = font + 'px Arial';
    const descriptions = o.intro ? wrapped(ctx, o.description, width - 32) : [];
    const headerHeight =
      title || descriptions.length
        ? Math.ceil(24 + (title ? font * 2 : 0) + descriptions.length * font * 1.35)
        : 0;
    const entries = o.legend ? legendRows(features, o, order) : [];
    const beside = o.position === 'Beside',
      overlay = !beside && o.position !== 'Below';
    const keyWidth = beside
      ? Math.max(230, Math.round(width * 0.32))
      : overlay
        ? Math.min(width - 24, Math.max(210, Math.round(width * 0.36)))
        : width;
    const keyPanel = panel(ctx, entries, keyWidth, +o.font, o.keyTitle, Number(o.columns), !!o.Compact, o);
    const info = panel(ctx, details, width, font, 'Feature information', 0, true, o, true);
    const side = beside && keyPanel.height <= height;
    const over = overlay && keyPanel.height <= height * 0.48;
    const below =
      !side && !over && keyPanel.height
        ? panel(ctx, entries, width, +o.font, o.keyTitle, +o.columns, !!o.Compact, o)
        : undefined;
    const fullWidth = width + (side && entries.length ? keyWidth : 0);
    const fullHeight = headerHeight + height + (below?.height ?? 0) + info.height;
    if (fullWidth * fullHeight > 12e6 || fullHeight > 8192)
      throw Error('Reduce the number of entries or resolution to stay within the 12 megapixel layout limit.');
    canvas.width = Math.ceil(fullWidth * ratio);
    canvas.height = Math.ceil(fullHeight * ratio);
    canvas.dataset.size = fullWidth + ' × ' + fullHeight;
    canvas.setAttribute('aria-label', 'Map download preview');
    ctx.scale(ratio, ratio);
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, fullWidth, fullHeight);
    ctx.fillStyle = '#171717';
    ctx.textBaseline = 'top';
    if (title) {
      ctx.font = '600 ' + font * 1.5 + 'px Arial';
      ctx.fillText(title, 16, 12, width - 32);
    }
    ctx.font = font + 'px Arial';
    descriptions.forEach((line, i) => ctx.fillText(line, 16, 12 + (title ? font * 2 : 0) + i * font * 1.35));
    ctx.drawImage(map.getCanvas(), 0, headerHeight, width, height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, headerHeight, width, height);
    ctx.clip();
    for (const f of features) {
      signal.throwIfAborted();
      const p = f.properties;
      if (f.geometry.type === 'Point') {
        const point = map.project(f.geometry.coordinates);
        ctx.save();
        ctx.translate(point.x, point.y + headerHeight);
        ctx.rotate(((pointed(p) ? 0 : p.rotation - (p.mapAligned ? map.getBearing() : 0)) * Math.PI) / 180);
        if (p.pin) await paintPin(ctx, p, scale);
        else if (p.kind === 'text') {
          ctx.font = `${p.fontSize * scale}px Arial`;
          const lines = wrapped(ctx, p.text || p.name, 240 * scale);
          const lineHeight = p.fontSize * scale * 1.2;
          const textWidth = Math.max(...lines.map((line) => ctx.measureText(line).width));
          ctx.globalAlpha = p.backgroundOpacity;
          ctx.fillStyle = p.background;
          ctx.fillRect(
            -textWidth / 2 - 4,
            (-lines.length * lineHeight) / 2 - 4,
            textWidth + 8,
            lines.length * lineHeight + 8,
          );
          ctx.globalAlpha = 1;
          ctx.fillStyle = p.textColor;
          ctx.textAlign = p.align;
          lines.forEach((line, i) =>
            ctx.fillText(
              line,
              p.align === 'left' ? -textWidth / 2 : p.align === 'right' ? textWidth / 2 : 0,
              (-lines.length * lineHeight) / 2 + i * lineHeight,
            ),
          );
        } else {
          ctx.fillStyle = 'white';
          ctx.beginPath();
          ctx.arc(0, 0, (p.size * scale) / 2 + 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = p.stroke;
          ctx.font = `${p.size * scale}px Arial`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            p.icon === 'number' ? String(features.indexOf(f) + 1) : p.icon === 'pin' ? '●' : '○',
            0,
            0,
          );
        }
        ctx.restore();
      } else if (f.geometry.type === 'LineString' && p.arrows !== 'none') {
        const coords = f.geometry.coordinates;
        for (const start of p.arrows === 'both' ? [true, false] : [p.arrows === 'start']) {
          const tip = map.project(start ? coords[0] : coords.at(-1)!);
          const tail = map.project(start ? coords[1] : coords.at(-2)!);
          ctx.save();
          ctx.translate(tip.x, tip.y + headerHeight);
          ctx.rotate(Math.atan2(tip.y - tail.y, tip.x - tail.x));
          ctx.fillStyle = p.stroke;
          ctx.globalAlpha = p.strokeOpacity;
          const size = Math.max(12, p.strokeWidth * 4) * scale;
          ctx.beginPath();
          ctx.moveTo(size / 2, 0);
          ctx.lineTo(-size / 2, -size / 2);
          ctx.lineTo(-size / 2, size / 2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }
    ctx.translate(0, headerHeight);
    const occupied: { x: number; y: number; w: number; h: number }[] = [];
    ctx.font = font + 'px Arial';
    for (const item of items) {
      const pt = map.project(item.position);
      if (pt.x < 0 || pt.x > width || pt.y < 0 || pt.y > height) continue;
      const lines = wrapped(ctx, item.text, width * 0.44);
      const icon = o.symbols && item.feature.properties.pin ? 26 : 0;
      const w = Math.max(0, ...lines.map((l) => ctx.measureText(l).width)) + 16 + icon,
        h = Math.max(24, lines.length * font * 1.25 + 8);
      const x = Math.max(0, Math.min(width - w, pt.x - w / 2));
      let y = Math.max(
        0,
        pt.y - h - 8 - (item.feature.properties.pin ? item.feature.properties.size * scale : 0),
      );
      for (let i = 0; i <= occupied.length; i++) {
        const hit = occupied.find((b) => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y);
        if (!hit) break;
        y = hit.y + hit.h + 3;
      }
      if (y + h > height - 22)
        throw Error('Too many labels for this map. Choose a compact section or fewer features.');
      occupied.push({ x, y, w, h });
      ctx.fillStyle = '#ffffffed';
      ctx.fillRect(x, y, w, h);
      if (icon) {
        ctx.save();
        ctx.translate(x + 15, y + h / 2);
        await paintPin(ctx, item.feature.properties, 1, true);
        ctx.restore();
      }
      ctx.fillStyle = '#171717';
      lines.forEach((l, i) => ctx.fillText(l, x + 8 + icon, y + 5 + i * font * 1.25));
    }
    if (o.north) {
      ctx.save();
      ctx.translate(o.position === 'Top right' && over ? 26 : width - 26, 34);
      ctx.rotate((-map.getBearing() * Math.PI) / 180);
      ctx.fillStyle = 'white';
      ctx.fillRect(-16, -28, 32, 54);
      ctx.fillStyle = '#171717';
      ctx.font = 'bold 15px Arial';
      ctx.fillText('N', -5, -23);
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(9, 19);
      ctx.lineTo(0, 13);
      ctx.lineTo(-9, 19);
      ctx.fill();
      ctx.restore();
    }
    if (o.scale) {
      const x = o.position === 'Bottom left' && over ? width - 136 : 12,
        y = height - 37;
      const meters = distance(map.unproject([x, y]).toArray(), map.unproject([x + 112, y]).toArray(), {
        units: 'meters',
      });
      ctx.fillStyle = 'white';
      ctx.fillRect(x - 4, y - 20, 120, 26);
      ctx.fillStyle = '#171717';
      ctx.fillRect(x, y, 112, 3);
      ctx.font = '13px Arial';
      ctx.fillText(
        Number((meters / distanceFactors[project.distanceUnit]).toPrecision(3)) + ' ' + project.distanceUnit,
        x,
        y - 17,
        110,
      );
    }
    if (over && entries.length)
      await keyPanel.paint(
        o.position.endsWith('right') ? width - keyWidth - 10 : 10,
        o.position.startsWith('Top') ? 10 : height - keyPanel.height - 30,
      );
    const credits =
      ATTRIBUTION +
      (features.some((f) => f.properties.pin?.type === 'flag') ? ' · flag-icons' : '') +
      (features.some((f) => ['symbol', 'standalone'].includes(f.properties.pin?.type ?? ''))
        ? ' · Pictogrammers'
        : '');
    ctx.font = Math.min(font, 16) + 'px Arial';
    const cw = Math.min(width, ctx.measureText(credits).width + 16);
    ctx.fillStyle = '#ffffffef';
    ctx.fillRect(width - cw, height - 21, cw, 21);
    ctx.fillStyle = '#171717';
    ctx.fillText(credits, width - cw + 8, height - 18, cw - 16);
    ctx.restore();
    if (side) await keyPanel.paint(width, headerHeight);
    await below?.paint(0, height + headerHeight);
    await info.paint(0, height + headerHeight + (below?.height ?? 0));
    signal.throwIfAborted();
    ctx.getImageData(0, 0, 1, 1);
    return canvas;
  }
  return { render, dispose };
}

function panel(
  ctx: CanvasRenderingContext2D,
  entries: Entry[],
  width: number,
  font: number,
  title: string,
  columns: number,
  compact: boolean,
  o: Settings,
  info = false,
) {
  const gap = compact ? 5 : 12;
  const count = Math.max(
    1,
    Math.min(entries.length, columns || Math.floor(width / (font * 16)), Math.floor(width / 125)),
  );
  const cell = (width - 20) / count;
  ctx.font = font + 'px Arial';
  const heights = Array(count).fill(title ? font * 1.5 + 14 : 8) as number[];
  const rows = entries.map((entry) => {
    const col = heights.indexOf(Math.min(...heights)),
      y = heights[col];
    const icon = !info || !!(o.symbols && entry.feature.properties.pin);
    const lines = wrapped(ctx, entry.text, cell - (icon ? 38 : 8));
    heights[col] += Math.max(icon ? 22 : 0, lines.length * font * 1.25) + gap;
    return { ...entry, x: 10 + col * cell, y, lines, icon };
  });
  const height = rows.length ? Math.ceil(Math.max(...heights) + 6) : 0;
  async function paint(left: number, top: number) {
    if (!height) return;
    ctx.save();
    ctx.translate(left, top);
    const bg = info ? '#ffffff' : o.bg;
    ctx.globalAlpha = info ? 1 : +o.opacity;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
    if (!info && o.Border) {
      ctx.strokeStyle = '#888';
      ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
    }
    const [r, g, b] = bg
      .slice(1)
      .match(/../g)!
      .map((v) => parseInt(v, 16));
    ctx.fillStyle = r * 0.299 + g * 0.587 + b * 0.114 < 130 ? 'white' : '#171717';
    ctx.font = 'bold ' + font + 'px Arial';
    ctx.fillText(title, 12, 9, width - 24);
    ctx.font = font + 'px Arial';
    for (const { feature: f, x, y, lines, icon } of rows) {
      const p = f.properties;
      if (icon) {
        ctx.save();
        ctx.translate(x + 12, y + 11);
        if (p.pin) await paintPin(ctx, p, 1, true);
        else if (f.geometry.type === 'Point') {
          ctx.fillStyle = p.kind === 'text' ? p.textColor : p.stroke;
          ctx.fillText(p.kind === 'text' ? 'T' : '●', -6, -8);
        } else {
          ctx.strokeStyle = p.stroke;
          ctx.lineWidth = Math.min(6, p.strokeWidth);
          ctx.setLineDash(p.strokeStyle === 'solid' ? [] : p.strokeStyle === 'dashed' ? [5, 3] : [1, 3]);
          ctx.beginPath();
          if (f.geometry.type === 'LineString') {
            ctx.moveTo(-11, 0);
            ctx.lineTo(11, 0);
          } else {
            if (p.radiusMeters) ctx.arc(0, 0, 8, 0, Math.PI * 2);
            else ctx.rect(-9, -6, 18, 12);
            ctx.fillStyle = p.fill;
            ctx.globalAlpha = p.fillOpacity;
            ctx.fill();
          }
          ctx.globalAlpha = p.strokeOpacity;
          ctx.stroke();
        }
        ctx.restore();
      }
      lines.forEach((line, i) => ctx.fillText(line, x + (icon ? 30 : 0), y + 3 + i * font * 1.25));
    }
    ctx.restore();
  }
  return { paint, height };
}
export async function imageBlob(
  canvas: HTMLCanvasElement,
  format: 'png' | 'jpg',
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error('The browser could not encode this image. Try a smaller resolution.')),
      format === 'jpg' ? 'image/jpeg' : 'image/png',
      Math.min(1, Math.max(0.1, quality)),
    ),
  );
}
export async function pdfBlob(
  canvas: HTMLCanvasElement,
  orientation: 'portrait' | 'landscape',
): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const width = pdf.internal.pageSize.getWidth() - 20;
  const height = pdf.internal.pageSize.getHeight() - 20;
  const scale = Math.min(width / canvas.width, height / canvas.height);
  pdf.addImage(
    canvas.toDataURL('image/png'),
    'PNG',
    (pdf.internal.pageSize.getWidth() - canvas.width * scale) / 2,
    (pdf.internal.pageSize.getHeight() - canvas.height * scale) / 2,
    canvas.width * scale,
    canvas.height * scale,
  );
  return pdf.output('blob');
}
