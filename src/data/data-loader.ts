/**
 * Data Loader
 * Loads data from various sources. Supports VTK structured volumetric formats (VTI).
 */

import vtkXMLImageDataReader from '@kitware/vtk.js/IO/XML/XMLImageDataReader';
import type { LoadedVolume, LodLevel, VTKImageData } from './types';
import { appConfig } from '@/config';

/** Minimal VTK ImageData-like interface used only for extraction (avoids importing VTK types). */
interface VTKImageDataLike {
  getDimensions(): number[];
  getOrigin(): number[];
  getSpacing(): number[];
  getExtent(): number[];
  getPointData(): { getScalars(): { getData(): Float32Array | Float64Array | Int8Array | Uint8Array | Int16Array | Uint16Array | Int32Array | Uint32Array; getNumberOfComponents(): number; getName?(): string } | null };
  getDirection?: () => number[];
}

/**
 * Builds a LoadedVolume from a VTK ImageData instance so the rest of the app
 * can use a thin abstraction instead of raw VTK objects.
 */
export function volumeFromVtkImageData(vtkImageData: VTKImageData): LoadedVolume {
  const vtk = vtkImageData as VTKImageDataLike;
  const dimensions = vtk.getDimensions() as [number, number, number];
  const origin = vtk.getOrigin() as [number, number, number];
  const spacing = vtk.getSpacing() as [number, number, number];
  const extent = vtk.getExtent() as [number, number, number, number, number, number];
  const scalars = vtk.getPointData().getScalars();
  if (scalars == null) {
    throw new Error('VTK ImageData has no point scalars; volume extraction requires scalar point data.');
  }
  const scalarArray = scalars.getData();
  const numberOfComponents = scalars.getNumberOfComponents();
  const scalarName = typeof scalars.getName === 'function' ? scalars.getName() : undefined;
  const direction = typeof vtk.getDirection === 'function' ? vtk.getDirection() : undefined;
  return {
    dimensions,
    spacing,
    origin,
    extent,
    scalarArray,
    numberOfComponents,
    ...(scalarName != null && { scalarName }),
    ...(direction != null && direction.length === 9 && { direction: direction as readonly number[] }),
  };
}

/** Stats extracted from VTK ImageData for display (dimensions, spacing, voxel count). */
export interface VolumeStatsFromVtk {
  dimensions: readonly [number, number, number];
  spacing: readonly [number, number, number];
  voxelCount: number;
}

/** Extract dimensions, spacing, and voxel count from VTK ImageData. */
export function getVolumeStatsFromVtkImageData(vtkImageData: VTKImageData): VolumeStatsFromVtk {
  const vtk = vtkImageData as VTKImageDataLike;
  const dimensions = vtk.getDimensions() as [number, number, number];
  const spacing = vtk.getSpacing() as [number, number, number];
  const voxelCount = dimensions[0] * dimensions[1] * dimensions[2];
  return { dimensions, spacing, voxelCount };
}

/**
 * Builds the VTI URL for a dataset and LOD level.
 * - full → `${basePath}/${datasetId}.vti`
 * - high | medium | low → `${basePath}/${datasetId}_${lodLevel}.vti`
 */
export function getVtiUrlForLod(basePath: string, datasetId: string, lodLevel: LodLevel): string {
  const base = basePath.replace(/\/$/, '');
  const suffix = lodLevel === 'full' ? '' : `_${lodLevel}`;
  return `${base}/${datasetId}${suffix}.vti`;
}

/**
 * Loads reduced VTI from the backend reduction API (TTK when available).
 * Uses POST /api/reduce; response is VTI bytes parsed via blob URL.
 * Optional signal supports cancellation (e.g. from async loader).
 */
export async function loadVolumeFromBackend(
  datasetId: string,
  lodLevel: LodLevel = 'full',
  signal?: AbortSignal,
): Promise<VTKImageData> {
  const base = appConfig.dataset.reductionApiUrl.replace(/\/$/, '');
  const res = await fetch(`${base}/api/reduce`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ datasetId, level: lodLevel }),
    signal,
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(`Reduction API error: ${res.status} ${msg}`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    return await loadVti(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Load from static base path (full or LOD URL with fallback to full). */
async function loadVolumeStatic(datasetId: string, lodLevel: LodLevel): Promise<VTKImageData> {
  const basePath = appConfig.dataset.basePath;
  const url = getVtiUrlForLod(basePath, datasetId, lodLevel);
  try {
    return await loadVti(url);
  } catch (err) {
    if (lodLevel === 'full') throw err;
    const fullUrl = getVtiUrlForLod(basePath, datasetId, 'full');
    return loadVti(fullUrl);
  }
}

/**
 * Loads the correct VTI for the given dataset and reduction level.
 * Uses backend (TTK-based dynamic reduction) when reductionApiUrl is set; falls back to static if backend fails.
 * Optional signal supports cancellation (e.g. from async loader).
 *
 * @param datasetId - Dataset id (e.g. 'ctBones')
 * @param lodLevel - 'full', 'high', 'medium', 'low'
 * @returns Promise resolving to the VTK ImageData instance
 */
export async function loadVolume(
  datasetId: string,
  lodLevel: LodLevel = 'full',
  signal?: AbortSignal,
): Promise<VTKImageData> {
  const apiUrl = appConfig.dataset.reductionApiUrl?.trim();
  if (apiUrl) {
    try {
      return await loadVolumeFromBackend(datasetId, lodLevel, signal);
    } catch {
      return loadVolumeStatic(datasetId, lodLevel);
    }
  }
  return loadVolumeStatic(datasetId, lodLevel);
}

/**
 * Loads a single .vti (VTK Image Data) file from the given URL and returns
 * the parsed VTK ImageData dataset. The URL must be reachable by the runtime
 * (e.g. same-origin for dev, or a full URL).
 *
 * @param url - Full URL or path to the .vti file (e.g. from config: `${basePath}/${datasetId}.vti`)
 * @returns Promise resolving to the VTK ImageData instance
 * @throws On fetch or parse failure
 */
export async function loadVti(url: string): Promise<VTKImageData> {
  const reader = vtkXMLImageDataReader.newInstance();
  await reader.setUrl(url);
  const output = reader.getOutputData();
  if (output == null) {
    throw new Error(`VTI load failed: no output from reader for ${url}`);
  }
  return output as VTKImageData;
}

/**
 * Loads a .vti file and returns a LoadedVolume (thin abstraction). Prefer this
 * when the rest of the app should not depend on VTK types.
 */
export async function loadVtiAsVolume(url: string): Promise<LoadedVolume> {
  const vtkData = await loadVti(url);
  return volumeFromVtkImageData(vtkData);
}

/**
 * DataLoader: facade for loading datasets. Use loadVti() or loadVtiAsVolume() for VTI files.
 */
export class DataLoader {
  /** Load VTI and return raw VTK ImageData. */
  async loadVti(url: string): Promise<VTKImageData> {
    return loadVti(url);
  }

  /** Load the correct VTI for dataset and LOD level; returns raw VTK ImageData. */
  async loadVolume(datasetId: string, lodLevel: LodLevel = 'full'): Promise<VTKImageData> {
    return loadVolume(datasetId, lodLevel);
  }

  /** Load VTI and return LoadedVolume (thin abstraction, no VTK dependency for callers). */
  async loadVtiAsVolume(url: string): Promise<LoadedVolume> {
    return loadVtiAsVolume(url);
  }
}

/**
 * Data Validator
 * Validates data against schemas
 */
export class DataValidator {
  // Placeholder implementation
}
