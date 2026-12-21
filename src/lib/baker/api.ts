// Shared API contract between the constructor UI and /api/bake.
import { BakeConfig } from '@/lib/baker/config';

export interface BakeReport {
  ok: boolean;
  svg_bytes: number;
  frames: number;
  keyframes: number;
  vertices: number;
  edges: number;
  topology_ok: boolean;
  loop_ok: boolean;
  max_chord_error_px: number;
  fit: {
    mode: string;
    scale: number;
    max_radius: number;
    margin: number;
  };
  warnings: string[];
  static_bytes: number | null;
}

export interface BakeExecutionInfo {
  available: boolean;
  version?: string;
  error?: string;
}

export interface BakeResponse {
  pythonSource: string;
  executed: boolean;
  execution?: BakeExecutionInfo;
  svg?: string;
  staticSvg?: string | null;
  report?: BakeReport;
  error?: string;
}

export interface BakeRequest {
  config: BakeConfig;
  /** false = only generate the Python source, do not run it. */
  run?: boolean;
}
