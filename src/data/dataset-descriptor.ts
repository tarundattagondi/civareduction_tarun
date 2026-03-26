/**
 * Dataset descriptor: JSON metadata for a volumetric dataset (grid, resolution, scalar fields, size).
 * Used by loader and LOD manager; no magic numbers — all from descriptor or config.
 */

import type { Dimensions, LodLevel } from './types';

/** Resolution level for loading (maps to LOD / backend reduce level). */
export type ResolutionLevel = 'coarse' | 'medium' | 'fine' | 'feature';

/** Descriptor for one scalar field in the dataset. */
export interface ScalarFieldDescriptor {
  name: string;
  numberOfComponents: number;
  dataType: string;
  range?: [number, number];
}

/** Dataset descriptor JSON schema (grid dimensions, resolution level, scalar fields, file size, voxel count). */
export interface DatasetDescriptor {
  id: string;
  /** Grid dimensions [nx, ny, nz]. */
  gridDimensions: Dimensions;
  /** Resolution level this descriptor describes. */
  resolutionLevel: ResolutionLevel;
  /** LOD level label for UI/backend (full | high | medium | low). */
  lodLevel: LodLevel;
  /** Scalar fields present in the dataset. */
  scalarFields: ScalarFieldDescriptor[];
  /** File size in bytes (optional). */
  fileSizeBytes?: number;
  /** Voxel count (product of gridDimensions). */
  voxelCount: number;
  /** Spacing [sx, sy, sz] (optional). */
  spacing?: [number, number, number];
  /** Origin [ox, oy, oz] (optional). */
  origin?: [number, number, number];
  /** Path or URL relative to dataset base path (optional). */
  path?: string;
}

/** Build voxel count from dimensions. */
export function voxelCountFromDimensions(dims: Dimensions): number {
  return dims[0] * dims[1] * dims[2];
}

/** Map resolution level to LOD level for backend/API. */
export function resolutionToLodLevel(level: ResolutionLevel): LodLevel {
  const map: Record<ResolutionLevel, LodLevel> = {
    coarse: 'low',
    medium: 'medium',
    fine: 'high',
    feature: 'full',
  };
  return map[level];
}
