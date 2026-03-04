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

export interface AppState {
  reduction: ReductionState;
}
