import React, { useRef, useEffect, useState } from 'react';
import { RendererManager, SceneManager } from '@/core/renderer';
import { loadVti } from '@/data';
import { appConfig } from '@/config';
import { store } from '@/state';

type VolumeStatus = 'idle' | 'loading' | 'loaded' | 'error';

function getDefaultVtiUrl(): string {
  const base = appConfig.dataset.basePath.replace(/\/$/, '');
  const id = appConfig.dataset.defaultDatasetId;
  return `${base}/${id}.vti`;
}

/** Scalar range for topology threshold (matches scene-manager OTF). */
const THRESHOLD_MIN = 0;
const THRESHOLD_MAX = 255;

export const App: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererManagerRef = useRef<RendererManager | null>(null);
  const sceneManagerRef = useRef<SceneManager | null>(null);
  const [volumeStatus, setVolumeStatus] = useState<VolumeStatus>('idle');
  const [topologyThreshold, setTopologyThreshold] = useState(() =>
    store.getState().reduction.topologyThreshold,
  );

  // Keep React state in sync with store so the slider reflects external updates
  useEffect(() => {
    return store.subscribe(() => {
      setTopologyThreshold(store.getState().reduction.topologyThreshold);
    });
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (container == null) return;

    const rendererManager = new RendererManager({
      container,
      background: [0.1, 0.1, 0.15],
      listenWindowResize: true,
    });
    const sceneManager = new SceneManager();

    rendererManagerRef.current = rendererManager;
    sceneManagerRef.current = sceneManager;

    let unsubscribeStore: (() => void) | undefined;

    rendererManager.init(() => {
      sceneManager.setRenderer(rendererManager.getRenderer());
      rendererManager.startRenderLoop();

      // When topology threshold changes, update volume OTF and re-render
      unsubscribeStore = store.subscribe(() => {
        const threshold = store.getState().reduction.topologyThreshold;
        sceneManager.setTopologyThreshold(threshold);
        rendererManager.render();
      });

      // Try to load default VTI so a volume is shown when the file exists
      const defaultUrl = getDefaultVtiUrl();
      const initialThreshold = store.getState().reduction.topologyThreshold;
      setVolumeStatus('loading');
      loadVti(defaultUrl)
        .then((vtkData) => {
          // Use grayscale for 0–255; OTF uses topologyThreshold (below = 0 opacity, above = ramp)
          sceneManager.setVolumeData(vtkData, 'grayscale', initialThreshold);
          sceneManager.resetCamera();
          rendererManager.render();
          setVolumeStatus('loaded');
        })
        .catch(() => {
          setVolumeStatus('error');
        });
    });

    return () => {
      unsubscribeStore?.();
      rendererManager.stopRenderLoop();
      sceneManager.dispose();
      rendererManager.dispose();
      rendererManagerRef.current = null;
      sceneManagerRef.current = null;
    };
  }, []);

  const statusMessage =
    volumeStatus === 'loading'
      ? 'Loading volume…'
      : volumeStatus === 'loaded'
        ? 'Volume loaded — Left-drag: rotate · Shift+drag: pan · Scroll: zoom'
        : volumeStatus === 'error'
          ? `No volume at ${getDefaultVtiUrl()}. Add a .vti file there or set VITE_DATA_PATH / VITE_DEFAULT_DATASET.`
          : 'CIVA Reduction';

  return (
    <div style={{ width: '100vw', height: '100vh', margin: 0, padding: 0, position: 'relative', overflow: 'hidden' }}>
      <div
        ref={containerRef}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: '100vw',
          height: '100vh',
          minWidth: 1,
          minHeight: 1,
        }}
        data-testid="vtk-container"
      />
      <div
        style={{
          position: 'absolute',
          top: 8,
          left: 8,
          zIndex: 1,
          color: '#fff',
          fontFamily: 'system-ui',
          fontSize: 14,
          pointerEvents: 'none',
          maxWidth: '60%',
          textShadow: '0 1px 2px rgba(0,0,0,0.8)',
        }}
      >
        {statusMessage}
      </div>

      {/* Topology threshold slider: sublevel-set filter (values below threshold = opacity 0) */}
      {volumeStatus === 'loaded' && (
        <div
          style={{
            position: 'absolute',
            bottom: 24,
            left: 24,
            right: 24,
            maxWidth: 320,
            zIndex: 1,
            pointerEvents: 'auto',
          }}
        >
          <label
            style={{
              display: 'block',
              color: '#fff',
              fontFamily: 'system-ui',
              fontSize: 12,
              marginBottom: 4,
              textShadow: '0 1px 2px rgba(0,0,0,0.8)',
            }}
          >
            Topology threshold (sublevel-set): {topologyThreshold}
          </label>
          <input
            type="range"
            min={THRESHOLD_MIN}
            max={THRESHOLD_MAX}
            step={1}
            value={topologyThreshold}
            onChange={(e) => store.setTopologyThreshold(Number(e.target.value))}
            style={{ width: '100%', cursor: 'pointer' }}
            data-testid="topology-threshold-slider"
          />
        </div>
      )}
    </div>
  );
};
