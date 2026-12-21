// Галерея: рендер статичного превью (первый кадр, t = 0) для карточек.
//
// Математика стиля зеркалирует Viewport.tsx (canvas): сплошной фон ->
// подмешивание цвета в фон (opacity = 1), прозрачный фон -> исходный цвет +
// атрибут opacity; слоты по осям для per-dim стиля; свечение через
// feGaussianBlur с дублированной «размытой» группой под чёткой группой.
import { type BakeConfig, effectiveDimension } from '@/lib/baker/config';
import { framePoints } from '@/lib/renderer/engine';
import { edgeAxes, getShape, subsampleEdges } from '@/lib/renderer/shapeRegistry';
import type { Point2D, Rotation } from '@/lib/renderer/types';

function hexToRgb(h: string): [number, number, number] {
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}

/** Пред-блендинг цвета линии с фоном (как mix() во Viewport). */
function mix(fg: string, bg: string, alpha: number): string {
  const [fr, fgn, fb] = hexToRgb(fg);
  const [br, bgn, bb] = hexToRgb(bg);
  const to = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${to(alpha * fr + (1 - alpha) * br)}${to(alpha * fgn + (1 - alpha) * bgn)}${to(
    alpha * fb + (1 - alpha) * bb
  )}`;
}

/** Число с заданным числом знаков, без хвостовых нулей и «-0». */
function num(v: number, decimals: number): string {
  const safe = Number.isFinite(v) ? v : 0;
  const rounded = Number(safe.toFixed(decimals));
  // String(-0) === "0", поэтому отрицательный ноль безопасен
  return String(rounded);
}

interface Bucket {
  color: string;
  opacity: number;
  width: number;
  d: string;
}

/**
 * Статичный первый кадр конфигурации как автономный маленький SVG.
 * Никаких анимаций — только фон, рёбра (LOD), вершины и капсула.
 */
export function renderPreviewSvg(config: BakeConfig): string {
  const effDim = effectiveDimension(config.geometry.shape, config.geometry.dimension);
  const shape = getShape(config.geometry.shape, effDim, config.geometry.params);

  const w = config.icon.width;
  const h = config.icon.height;
  const halfMin = Math.min(w, h) / 2;
  const precision = config.optimization.precision;
  const rotations = config.geometry.rotations as Rotation[];
  const settings = {
    isometric: config.geometry.isometric,
    distance: config.geometry.distance,
  };

  // Масштаб как у бейкера: сэмплируем максимальный |x|,|y| по 33 углам
  // полного цикла (проекция с масштабом 1), затем вписываем в halfMin.
  let scale: number;
  if (config.icon.fitMode === 'auto') {
    const samples = 33;
    let maxRadius = 1e-9;
    for (let s = 0; s < samples; s++) {
      const angle = (Math.PI * 2 * s) / (samples - 1);
      const pts = framePoints(shape, angle, rotations, settings, 1);
      for (const [x, y] of pts) {
        const r = Math.max(Math.abs(x), Math.abs(y));
        if (r > maxRadius) maxRadius = r;
      }
    }
    scale = (halfMin * (1 - config.icon.paddingPercent / 100)) / maxRadius;
  } else {
    scale = config.icon.manualScale;
  }

  const points: Point2D[] = framePoints(shape, 0, rotations, settings, scale);

  const solidBg = config.style.background.mode === 'solid';
  const bgColor = config.style.background.color;
  const axes = config.style.perDim.enabled ? edgeAxes(shape) : null;

  // Стиль линии: pre-blend на сплошном фоне, иначе исходный цвет + opacity.
  const paint = (color: string, opacity: number): { stroke: string; opacityAttr: string } =>
    solidBg
      ? { stroke: mix(color, bgColor, opacity), opacityAttr: '' }
      : { stroke: color, opacityAttr: ` stroke-opacity="${num(opacity, 3)}"` };

  // Рёбра: LOD + один <path> на стилевой бакет (по оси при perDim).
  const keptSet = new Set(subsampleEdges(shape.connections, config.optimization.edgePercent));
  const buckets: Bucket[] = [];
  const bucketByKey = new Map<number, number>();
  shape.connections.forEach((edge, i) => {
    if (!keptSet.has(edge)) return;
    const slot = axes
      ? (config.style.perDim.slots[axes[i]] ?? config.style.perDim.slots[9])
      : config.style.edge;
    const key = axes ? axes[i] : -1;
    let bi = bucketByKey.get(key);
    if (bi === undefined) {
      bi = buckets.length;
      bucketByKey.set(key, bi);
      buckets.push({ color: slot.color, opacity: slot.opacity, width: slot.width, d: '' });
    }
    const p1 = points[edge[0]];
    const p2 = points[edge[1]];
    buckets[bi].d +=
      `M${num(p1[0], precision)} ${num(p1[1], precision)}` +
      `L${num(p2[0], precision)} ${num(p2[1], precision)}`;
  });

  const paths = buckets
    .map((b) => {
      const p = paint(b.color, b.opacity);
      return (
        `<path d="${b.d}" fill="none" stroke="${p.stroke}" stroke-width="${num(b.width, 4)}"` +
        `${p.opacityAttr} stroke-linecap="round"/>`
      );
    })
    .join('');

  // Свечение: размытая копия рёбер ПОД чёткой группой, чтобы линии
  // оставались читаемыми (сравнимо с shadowBlur в canvas-рендере).
  let edgeMarkup: string;
  if (config.style.glow.enabled) {
    edgeMarkup = `<g filter="url(#gl)">${paths}</g><g>${paths}</g>`;
  } else {
    edgeMarkup = `<g>${paths}</g>`;
  }

  // Вершины: те же правила autoHide + pre-blend, r = max(0.5, width/2).
  let vertexMarkup = '';
  const showVertices =
    config.style.vertices.show &&
    !(
      config.optimization.autoHideVertices &&
      shape.vertices.length > config.optimization.autoHideThreshold
    );
  if (showVertices && points.length > 0) {
    const radius = Math.max(0.5, config.style.vertices.width / 2);
    const solid = solidBg;
    const fill = solid
      ? mix(config.style.vertices.color, bgColor, config.style.vertices.opacity)
      : config.style.vertices.color;
    const fillOpacity = solid ? '' : ` fill-opacity="${num(config.style.vertices.opacity, 3)}"`;
    const circles = points
      .map((p) => `<circle cx="${num(p[0], precision)}" cy="${num(p[1], precision)}" r="${num(radius, precision)}"/>`)
      .join('');
    vertexMarkup = `<g fill="${fill}"${fillOpacity}>${circles}</g>`;
  }

  // Капсула-маркер на выбранной вершине.
  let capsuleMarkup = '';
  if (config.style.capsule.show && points.length > 0) {
    const vi = Math.min(config.style.capsule.vertexIndex, points.length - 1);
    const p = points[vi];
    capsuleMarkup = `<circle cx="${num(p[0], precision)}" cy="${num(p[1], precision)}" r="${num(
      config.style.capsule.radius,
      precision
    )}" fill="${config.style.capsule.color}"/>`;
  }

  const cx = num(config.icon.centerX, precision);
  const cy = num(config.icon.centerY, precision);
  const cam = num(config.style.cameraRotationDeg, 2);

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">`
  );
  if (config.style.glow.enabled) {
    parts.push(
      `<defs><filter id="gl" x="-40%" y="-40%" width="180%" height="180%">` +
        `<feGaussianBlur stdDeviation="${num(config.style.glow.strength, 4)}"/></filter></defs>`
    );
  }
  if (solidBg) {
    const rx = num((config.style.background.cornerRadiusPercent / 100) * halfMin, 2);
    parts.push(
      `<rect x="0" y="0" width="${w}" height="${h}" fill="${bgColor}" rx="${rx}"/>`
    );
  }
  parts.push(`<g transform="translate(${cx},${cy}) rotate(${cam})">`);
  parts.push(edgeMarkup);
  parts.push(vertexMarkup);
  parts.push(capsuleMarkup);
  parts.push('</g>');
  parts.push('</svg>');
  return parts.join('');
}
