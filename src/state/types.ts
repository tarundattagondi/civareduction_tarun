/**
 * Application state shape. Reduction-related state (e.g. topology threshold).
 */

export interface ReductionState {
  /** Topology threshold (e.g. ISO/sublevel-set filter value). */
  topologyThreshold: number;
}

export interface AppState {
  reduction: ReductionState;
}
