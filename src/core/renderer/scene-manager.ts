/**
 * Scene Manager
 * Creates and manages the 3D scene: volume (VolumeMapper + Volume) with OTF/CTF.
 * Supports topology-aligned OTF: values below topologyThreshold have opacity 0, above threshold visible (ramp).
 */

import vtkVolume from '@kitware/vtk.js/Rendering/Core/Volume';
import vtkVolumeMapper from '@kitware/vtk.js/Rendering/Core/VolumeMapper';
import vtkVolumeProperty from '@kitware/vtk.js/Rendering/Core/VolumeProperty';
import vtkPiecewiseFunction from '@kitware/vtk.js/Common/DataModel/PiecewiseFunction';
import vtkColorTransferFunction from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction';
import { appConfig } from '@/config';
import { validateVolumeData } from './rendering-validation';

/** Preset for volume color/opacity. */
export type VolumePreset = 'grayscale' | 'bone';

/** VTK ImageData (from loadVti). Typed as unknown to avoid data module dependency. */
type VTKImageDataLike = unknown;

export class SceneManager {
  private volume: ReturnType<typeof vtkVolume.newInstance> | null = null;
  private volumeMapper: ReturnType<typeof vtkVolumeMapper.newInstance> | null = null;
  private renderer: ReturnType<typeof import('@kitware/vtk.js/Rendering/Core/Renderer').default.newInstance> | null = null;

  /**
   * Set the renderer to which volumes will be added. Call before setVolumeData.
   */
  setRenderer(renderer: ReturnType<typeof import('@kitware/vtk.js/Rendering/Core/Renderer').default.newInstance>): void {
    this.renderer = renderer;
  }

  /**
   * Build a grayscale OTF/CTF for 0–255 scalar data (e.g. CT intensity).
   * Opacity is raised so the volume is clearly visible in the view.
   */
  private static buildGrayscaleTransferFunctions(): {
    otf: ReturnType<typeof vtkPiecewiseFunction.newInstance>;
    ctf: ReturnType<typeof vtkColorTransferFunction.newInstance>;
  } {
    const otf = vtkPiecewiseFunction.newInstance();
    otf.addPoint(0, 0);
    otf.addPoint(32, 0.25);
    otf.addPoint(128, 0.5);
    otf.addPoint(255, 0.85);

    const ctf = vtkColorTransferFunction.newInstance();
    ctf.addRGBPoint(0, 0.1, 0.1, 0.1);
    ctf.addRGBPoint(128, 0.5, 0.5, 0.5);
    ctf.addRGBPoint(255, 1, 1, 1);

    return { otf, ctf };
  }

  /**
   * Build a bone-like preset (Hounsfield-style): air transparent, soft tissue dim, bone bright.
   * CTF: grayscale ramp (dark to white) for CT density.
   */
  private static buildBoneTransferFunctions(): {
    otf: ReturnType<typeof vtkPiecewiseFunction.newInstance>;
    ctf: ReturnType<typeof vtkColorTransferFunction.newInstance>;
  } {
    const otf = vtkPiecewiseFunction.newInstance();
    otf.addPoint(-3024, 0);
    otf.addPoint(-16, 0);
    otf.addPoint(641, 0.72);
    otf.addPoint(3071, 0.89);

    const ctf = vtkColorTransferFunction.newInstance();
    ctf.addRGBPoint(-3024, 0, 0, 0);
    ctf.addRGBPoint(-16, 0.2, 0.2, 0.2);
    ctf.addRGBPoint(641, 0.88, 0.83, 0.76);
    ctf.addRGBPoint(3071, 1, 1, 1);
    return { otf, ctf };
  }

  /**
   * Build an opacity transfer function for topology-aligned reduction:
   * - Values **below** topologyThreshold → opacity 0 (invisible, sublevel-set removed).
   * - Values **at and above** threshold → visible via a ramp (0 at threshold, up to 0.85 at max).
   * Scalar range from config (no magic numbers). When threshold changes, caller should update OTF and re-render.
   */
  private static buildThresholdedOTF(threshold: number): ReturnType<typeof vtkPiecewiseFunction.newInstance> {
    const otf = vtkPiecewiseFunction.newInstance();
    const minVal = appConfig.rendering.scalarRangeMin;
    const maxVal = appConfig.rendering.scalarRangeMax;
    const t = Math.max(minVal, Math.min(maxVal, threshold));
    if (t >= maxVal) {
      otf.addPoint(minVal, 0);
      otf.addPoint(maxVal, 0);
      return otf;
    }
    otf.addPoint(minVal, 0);
    otf.addPoint(t, 0);
    const span = maxVal - t;
    otf.addPoint(t + span * 0.2, 0.35);
    otf.addPoint(maxVal, 0.85);
    return otf;
  }

  /**
   * Set volume image data and add a volume to the scene with the given preset.
   * Validates bounds, orientation, and buffers (no NaNs) before rendering.
   * Uses topologyThreshold for the OTF: below threshold = opacity 0, above = ramp.
   * imageData must be a VTK ImageData instance (e.g. from loadVti()).
   */
  setVolumeData(
    imageData: VTKImageDataLike,
    preset: VolumePreset = 'grayscale',
    topologyThreshold: number = 0,
  ): void {
    if (this.renderer == null) {
      throw new Error('SceneManager: setRenderer() must be called before setVolumeData().');
    }

    const validation = validateVolumeData(imageData);
    if (!validation.valid) {
      throw new Error(`Volume validation failed: ${validation.errors.join('; ')}`);
    }

    this.removeVolume();

    const mapper = vtkVolumeMapper.newInstance();
    mapper.setInputData(imageData as Parameters<typeof mapper.setInputData>[0]);

    const volumeProperty = vtkVolumeProperty.newInstance();
    const otf = SceneManager.buildThresholdedOTF(topologyThreshold);
    const ctf =
      preset === 'bone'
        ? SceneManager.buildBoneTransferFunctions().ctf
        : SceneManager.buildGrayscaleTransferFunctions().ctf;
    volumeProperty.setScalarOpacity(0, otf);
    volumeProperty.setRGBTransferFunction(0, ctf);

    const volume = vtkVolume.newInstance();
    volume.setMapper(mapper);
    volume.setProperty(volumeProperty);

    this.renderer.addVolume(volume);
    this.volumeMapper = mapper;
    this.volume = volume;
  }

  /**
   * Update the volume's opacity transfer function to use the new topology threshold.
   * Values below threshold → opacity 0; above → visible (ramp). Triggers no render by itself; caller should re-render.
   */
  setTopologyThreshold(threshold: number): void {
    if (this.volume == null) return;
    const property = this.volume.getProperty();
    if (property == null) return;
    const otf = SceneManager.buildThresholdedOTF(threshold);
    property.setScalarOpacity(0, otf);
  }

  /** Remove the current volume from the scene. */
  removeVolume(): void {
    if (this.renderer != null && this.volume != null) {
      this.renderer.removeVolume(this.volume);
      this.volume.delete?.();
      this.volumeMapper?.delete?.();
      this.volume = null;
      this.volumeMapper = null;
    }
  }

  /** Reset the camera to show the full volume (call after setVolumeData). */
  resetCamera(): void {
    if (this.renderer != null) {
      this.renderer.resetCamera();
    }
  }

  /** Release references. Call when tearing down. */
  dispose(): void {
    this.removeVolume();
    this.renderer = null;
  }
}
