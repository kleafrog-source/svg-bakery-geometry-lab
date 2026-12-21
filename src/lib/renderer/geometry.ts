import { Matrix } from '@/lib/renderer/matrix';
import { Point, Point2D, Rotation } from '@/lib/renderer/types';

export function getVertices(dimension: number): Point[] {
  const vertices: Point[] = [];
  const n = Math.pow(2, dimension);

  for (let i = 0; i < n; i++) {
    const vertex = i.toString(2)
      .padStart(dimension, '0')
      .split('')
      .map(bit => parseInt(bit) === 0 ? -1 : 1);
    vertices.push(vertex);
  }

  return vertices;
}

export function getProjectionMatrix(dimension: number, perspective: number): number[][] {
  if (dimension === 2) {
    return Matrix.identity(2);
  }

  const matrix = Array(dimension - 1).fill(0).map(() =>
    Array(dimension).fill(0)
  );

  for (let i = 0; i < dimension - 1; i++) {
    matrix[i][i] = perspective;
  }

  return matrix;
}

export function getRotationMatrix(axis1: number, axis2: number, dimension: number, angle: number): number[][] {
  // Validate axes are within dimension bounds
  if (axis1 >= dimension || axis2 >= dimension || axis1 < 0 || axis2 < 0) {
    throw new Error(`Invalid axis values: ${axis1}, ${axis2} for dimension ${dimension}`);
  }

  const matrix = Matrix.identity(dimension);

  matrix[axis1][axis1] = Math.cos(angle);
  matrix[axis1][axis2] = -Math.sin(angle);
  matrix[axis2][axis1] = Math.sin(angle);
  matrix[axis2][axis2] = Math.cos(angle);

  return matrix;
}

export function getAxisName(index: number): string {
  return index < 3 ? String.fromCharCode(index + 88) : String.fromCharCode(90 - index);
}

export function getListOfRotations(dimension: number): Rotation[] {
  const list: Rotation[] = [];
  for (let first = 0; first < dimension - 1; first++) {
    for (let last = first + 1; last < dimension; last++) {
      list.push([first, last]);
    }
  }
  return list;
}

export function getConnections(dimension: number): [number, number][] {
  const connections: [number, number][] = [];
  const numPoints = Math.pow(2, dimension);

  for (let d = 1; d < dimension + 1; d++) {
    const step = Math.pow(2, d);
    const size = Math.pow(2, d-1);
    for (let i = 0; i < numPoints; i += step) {
      for (let j = 0; j < size; j++) {
        connections.push([i + j, i + j + size]);
      }
    }
  }

  return connections;
}

export const DIMENSION_NAMES = [
  'Square', 'Cube', 'Tesseract', 'Penteract',
  'Hexeract', 'Hepteract', 'Octeract', 'Enneract', 'Dekeract'
];
