export type Point2D = [number, number];
export type Point = number[];
export type Rotation = [number, number];

export interface CanvasSize {
  width: number;
  height: number;
}

export interface Shape {
  vertices: Point[];
  connections: [number, number][];
  /** Optional per-vertex polarity metadata used by Magnetic Orbitals. */
  vertexPolarity?: (-1 | 0 | 1)[];
  /** Optional per-edge polarity metadata; zero denotes a nodal transition. */
  edgePolarity?: (-1 | 0 | 1)[];
  /** Optional threshold shell index for each edge. */
  edgeShell?: number[];
}
