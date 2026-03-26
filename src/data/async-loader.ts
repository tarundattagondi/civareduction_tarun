/**
 * Async data loading with progress reporting, cancellation support, and error handling.
 * Supports coarse / medium / fine / feature resolution levels.
 */

import type { LodLevel, VTKImageData } from './types';
import type { DatasetDescriptor, ResolutionLevel } from './dataset-descriptor';
import { resolutionToLodLevel } from './dataset-descriptor';
import { loadVolume } from './data-loader';
import { appConfig } from '@/config';

export type LoadProgress = {
  phase: 'fetch' | 'parse' | 'done';
  progress: number;
  message?: string;
};

export interface LoadOptions {
  datasetId: string;
  resolutionLevel: ResolutionLevel;
  descriptor?: DatasetDescriptor | null;
  signal?: AbortSignal;
  onProgress?: (p: LoadProgress) => void;
}

export interface LoadResult {
  data: VTKImageData;
  descriptor: DatasetDescriptor | null;
  lodLevel: LodLevel;
}

export class LoadError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
    public readonly cancelled?: boolean,
  ) {
    super(message);
    this.name = 'LoadError';
  }
}

/**
 * Load volume with progress reporting and cancellation.
 * Only one resolution active per load; supports coarse, medium, fine, feature via ResolutionLevel.
 */
export async function loadVolumeAsync(options: LoadOptions): Promise<LoadResult> {
  const { datasetId, resolutionLevel, signal, onProgress } = options;
  const lodLevel = options.descriptor?.lodLevel ?? resolutionToLodLevel(resolutionLevel);

  if (signal?.aborted) {
    throw new LoadError('Load cancelled', undefined, true);
  }

  const report = (phase: LoadProgress['phase'], progress: number, message?: string) => {
    onProgress?.({ phase, progress, message });
  };

  report('fetch', 0, `Loading ${datasetId} (${resolutionLevel})…`);

  try {
    report('fetch', 0.2);
    const data = await loadVolume(datasetId, lodLevel, signal);
    if (signal?.aborted) {
      throw new LoadError('Load cancelled', undefined, true);
    }
    report('parse', 0.8, 'Parsing volume…');
    report('done', 1, 'Done');
    return {
      data,
      descriptor: options.descriptor ?? null,
      lodLevel,
    };
  } catch (err) {
    if (err instanceof LoadError && err.cancelled) throw err;
    if (signal?.aborted) {
      throw new LoadError('Load cancelled', err, true);
    }
    throw new LoadError(
      err instanceof Error ? err.message : String(err),
      err,
      false,
    );
  }
}

/** Fetch dataset descriptor JSON from base path. */
export async function loadDescriptor(
  datasetId: string,
  signal?: AbortSignal,
): Promise<DatasetDescriptor | null> {
  const base = appConfig.dataset.basePath.replace(/\/$/, '');
  const url = `${base}/${datasetId}.descriptor.json`;
  const res = await fetch(url, { signal });
  if (!res.ok) return null;
  const json = (await res.json()) as DatasetDescriptor;
  if (!json.id || !json.gridDimensions || !Array.isArray(json.scalarFields)) {
    return null;
  }
  return json;
}
