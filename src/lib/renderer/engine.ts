// Geometric pipeline ported 1:1 from the supplied renderer
// (github.com/Abstract-Mindfreak/n-dimentional-render, src/components/Canvas.tsx).
// The same pipeline is mirrored by the generated Python baker so that the
// live preview and the baked SVG agree on the math.
import { Matrix } from '@/lib/renderer/matrix';
import { getProjectionMatrix, getRotationMatrix } from '@/lib/renderer/geometry';
import { Point, Point2D, Rotation, Shape } from '@/lib/renderer/types';

export interface ProjectionSettings {
  isometric: boolean;
  distance: number;
}

/**
 * Projects a single vertex for a given rotation angle.
 * Mirrors the per-vertex math in the original Canvas.tsx draw():
 *   rotated = R1 @ R2 @ ... @ vertex (in the order planes are listed)
 *   then sequential perspective collapse nD -> 2D, then scaling.
 */
export function projectVertex(
  vertex: Point,
  angle: number,
  rotations: Rotation[],
  settings: ProjectionSettings,
  scaling: number
): Point2D {
  let rotated = Matrix.identity(vertex.length);

  rotations.forEach(([axis1, axis2]) => {
    if (axis1 < vertex.length && axis2 < vertex.length) {
      rotated = Matrix.dot(
        rotated,
        getRotationMatrix(axis1, axis2, vertex.length, angle)
      );
    }
  });

  let point = Matrix.transpose([vertex]);
  rotated = Matrix.dot(rotated, point);
  let projected = rotated;

  for (let j = vertex.length; j > 2; j--) {
    const perspective = settings.isometric
      ? 1
      : 1 / (settings.distance + projected[j - 1][0]);
    projected = Matrix.dot(getProjectionMatrix(j, perspective), projected);
  }

  projected = Matrix.scale(projected, scaling);
  return [projected[0][0], projected[1][0]];
}

/** Projects all vertices of a shape for a given angle (one animation frame). */
export function framePoints(
  shape: Shape,
  angle: number,
  rotations: Rotation[],
  settings: ProjectionSettings,
  scaling: number
): Point2D[] {
  return shape.vertices.map((v) =>
    projectVertex(v, angle, rotations, settings, scaling)
  );
}

/**
 * Auto-fit scale for the live preview: sampling the projected max radius
 * over a full loop, then fitting it into (halfMin - margin) * zoom.
 * Mirrored by the Python baker's auto-fit sampling idea.
 */
export function autoFitScale(
  shape: Shape,
  rotations: Rotation[],
  settings: ProjectionSettings,
  canvas: { width: number; height: number },
  zoom: number
): number {
  const samples = 33;
  let maxR = 1e-9;
  for (let s = 0; s < samples; s++) {
    const angle = (Math.PI * 2 * s) / (samples - 1);
    const pts = shape.vertices.map((v) =>
      projectVertex(v, angle, rotations, settings, 1)
    );
    for (const [x, y] of pts) {
      const r = Math.max(Math.abs(x), Math.abs(y));
      if (r > maxR) maxR = r;
    }
  }
  const halfMin = Math.min(canvas.width, canvas.height) / 2;
  const margin = halfMin * 0.08;
  return ((halfMin - margin) * zoom) / maxR;
}
