/**
 * Application state shape. Reduction-related state (e.g. topology threshold, LOD level).
 */

/** LOD level for volume rendering (matches data module LodLevel). */
export type LodLevel = 'full' | 'high' | 'medium' | 'low';

export interface ReductionState {
  /** Topology threshold (e.g. ISO/sublevel-set filter value). */
  topologyThreshold: number;
  /** LOD level: 'full' | 'high' (256³) | 'medium' (128³) | 'low' (64³). */
  lodLevel: LodLevel;
}

/** Stats for the currently loaded volume (updated when volume or LOD changes). */
export interface VolumeStats {
  dimensions: readonly [number, number, number];
  spacing: readonly [number, number, number];
  voxelCount: number;
  loadTimeMs: number;
}

export interface AppState {
  reduction: ReductionState;
  volumeStats: VolumeStats | null;
}
