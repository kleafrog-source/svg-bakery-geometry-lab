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
}
