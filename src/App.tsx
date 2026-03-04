import React, { useRef, useEffect, useState } from 'react';
import { RendererManager, SceneManager } from '@/core/renderer';
import { loadVolume } from '@/data';
import { appConfig } from '@/config';
import { store } from '@/state';
import type { LodLevel } from '@/state';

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
  const lastLodLevelRef = useRef<LodLevel | null>(null);
  const [volumeStatus, setVolumeStatus] = useState<VolumeStatus>('idle');
  const [topologyThreshold, setTopologyThreshold] = useState(() =>
    store.getState().reduction.topologyThreshold,
  );
  const [lodLevel, setLodLevel] = useState<LodLevel>(() => store.getState().reduction.lodLevel);

  // Keep React state in sync with store so the slider and LOD buttons reflect external updates
  useEffect(() => {
    return store.subscribe(() => {
      const { reduction } = store.getState();
      setTopologyThreshold(reduction.topologyThreshold);
      setLodLevel(reduction.lodLevel);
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

      const datasetId = appConfig.dataset.defaultDatasetId;

      const applyVolume = (
        vtkData: Awaited<ReturnType<typeof loadVolume>>,
        threshold: number,
        resetCamera = true,
      ) => {
        sceneManager.setVolumeData(vtkData, 'grayscale', threshold);
        if (resetCamera) sceneManager.resetCamera();
        rendererManager.render();
      };

      // When store changes: update OTF; if lodLevel changed, load that level's volume and update VolumeMapper
      unsubscribeStore = store.subscribe(() => {
        const { reduction } = store.getState();
        const { topologyThreshold: threshold, lodLevel: currentLodLevel } = reduction;

        sceneManager.setTopologyThreshold(threshold);
        rendererManager.render();

        const prevLodLevel = lastLodLevelRef.current;
        if (prevLodLevel !== currentLodLevel) {
          lastLodLevelRef.current = currentLodLevel;
          loadVolume(datasetId, currentLodLevel)
            .then((vtkData) => {
              applyVolume(vtkData, threshold, false);
            })
            .catch(() => {
              lastLodLevelRef.current = prevLodLevel;
            });
        }
      });

      // Initial load: use current lodLevel from store
      const initialLodLevel = store.getState().reduction.lodLevel;
      const initialThreshold = store.getState().reduction.topologyThreshold;
      lastLodLevelRef.current = initialLodLevel;
      setVolumeStatus('loading');
      loadVolume(datasetId, initialLodLevel)
        .then((vtkData) => {
          applyVolume(vtkData, initialThreshold);
          setVolumeStatus('loaded');
        })
        .catch(() => {
          setVolumeStatus('error');
          lastLodLevelRef.current = null;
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

      {/* LOD level buttons + topology threshold slider */}
      {volumeStatus === 'loaded' && (
        <div
          style={{
            position: 'absolute',
            bottom: 24,
            left: 24,
            right: 24,
            maxWidth: 360,
            zIndex: 1,
            pointerEvents: 'auto',
          }}
        >
          <div style={{ marginBottom: 12 }}>
            <span
              style={{
                display: 'block',
                color: '#fff',
                fontFamily: 'system-ui',
                fontSize: 12,
                marginBottom: 6,
                textShadow: '0 1px 2px rgba(0,0,0,0.8)',
              }}
            >
              LOD level
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['full', 'high', 'medium', 'low'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => store.setLodLevel(level)}
                  style={{
                    padding: '6px 12px',
                    fontSize: 12,
                    fontFamily: 'system-ui',
                    cursor: 'pointer',
                    border: '1px solid rgba(255,255,255,0.4)',
                    borderRadius: 4,
                    background: lodLevel === level ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.3)',
                    color: '#fff',
                  }}
                  data-testid={`lod-${level}`}
                >
                  {level === 'full' ? 'Full' : level.charAt(0).toUpperCase() + level.slice(1)}
                </button>
              ))}
            </div>
          </div>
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
