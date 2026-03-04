/**
 * Central store for app state. Holds reduction state (e.g. topologyThreshold).
 * Actions update state and notify subscribers. No UI in this module.
 */

import type { AppState, LodLevel } from './types';

const initialState: AppState = {
  reduction: {
    topologyThreshold: 0,
    lodLevel: 'high',
  },
};

let state: AppState = { ...initialState };
const listeners: Array<() => void> = [];

function getState(): AppState {
  return state;
}

function setState(next: Partial<AppState> | ((prev: AppState) => Partial<AppState>)): void {
  const nextPartial = typeof next === 'function' ? next(state) : next;
  state = {
    ...state,
    ...nextPartial,
    ...(nextPartial.reduction != null && {
      reduction: { ...state.reduction, ...nextPartial.reduction },
    }),
  };
  listeners.forEach((fn) => fn());
}

/** Set the topology threshold (e.g. ISO value for sublevel-set filtering). */
function setTopologyThreshold(value: number): void {
  setState({
    reduction: {
      ...state.reduction,
      topologyThreshold: value,
    },
  });
}

/** Set the LOD level (e.g. 'high' | 'medium' | 'low' | 'full'). */
function setLodLevel(level: LodLevel): void {
  setState({
    reduction: {
      ...state.reduction,
      lodLevel: level,
    },
  });
}

function subscribe(listener: () => void): () => void {
  listeners.push(listener);
  return () => {
    const i = listeners.indexOf(listener);
    if (i !== -1) listeners.splice(i, 1);
  };
}

export const store = {
  getState,
  setState,
  setTopologyThreshold,
  setLodLevel,
  subscribe,
};
