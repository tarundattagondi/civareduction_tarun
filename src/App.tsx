import React, { useRef, useEffect, useState } from 'react';
import { RendererManager, SceneManager } from '@/core/renderer';
import { getVolumeStatsFromVtkImageData, loadVolume } from '@/data';
import { appConfig } from '@/config';
import { store } from '@/state';
import type { LodLevel, VolumeStats } from '@/state';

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
  const [volumeStats, setVolumeStats] = useState<VolumeStats | null>(() => store.getState().volumeStats);

  // Keep React state in sync with store (slider, LOD buttons, volume stats)
  useEffect(() => {
    return store.subscribe(() => {
      const s = store.getState();
      setTopologyThreshold(s.reduction.topologyThreshold);
      setLodLevel(s.reduction.lodLevel);
      setVolumeStats(s.volumeStats);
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
        loadTimeMs?: number,
      ) => {
        sceneManager.setVolumeData(vtkData, 'grayscale', threshold);
        if (resetCamera) sceneManager.resetCamera();
        rendererManager.render();
        const stats = getVolumeStatsFromVtkImageData(vtkData);
        store.setVolumeStats({
          ...stats,
          loadTimeMs: loadTimeMs ?? 0,
        });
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
          const t0 = performance.now();
          loadVolume(datasetId, currentLodLevel)
            .then((vtkData) => {
              const loadTimeMs = performance.now() - t0;
              applyVolume(vtkData, threshold, false, loadTimeMs);
            })
            .catch(() => {
              lastLodLevelRef.current = prevLodLevel;
              store.setVolumeStats(null);
            });
        }
      });

      // Initial load: use current lodLevel from store
      const initialLodLevel = store.getState().reduction.lodLevel;
      const initialThreshold = store.getState().reduction.topologyThreshold;
      lastLodLevelRef.current = initialLodLevel;
      setVolumeStatus('loading');
      store.setVolumeStats(null);
      const t0 = performance.now();
      loadVolume(datasetId, initialLodLevel)
        .then((vtkData) => {
          const loadTimeMs = performance.now() - t0;
          applyVolume(vtkData, initialThreshold, true, loadTimeMs);
          setVolumeStatus('loaded');
        })
        .catch(() => {
          setVolumeStatus('error');
          lastLodLevelRef.current = null;
          store.setVolumeStats(null);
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
        ? 'Left-drag: rotate · Shift+drag: pan · Scroll: zoom'
        : volumeStatus === 'error'
          ? `No volume at ${getDefaultVtiUrl()}`
          : 'CIVA Reduction';

  const dashboardPanelStyle: React.CSSProperties = {
    position: 'absolute',
    top: 24,
    right: 24,
    bottom: 24,
    width: 300,
    maxWidth: 'calc(100vw - 48px)',
    zIndex: 1,
    pointerEvents: 'auto',
    background: 'linear-gradient(160deg, rgba(18, 22, 32, 0.94) 0%, rgba(28, 32, 48, 0.92) 100%)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    borderRadius: 16,
    border: '1px solid rgba(255, 255, 255, 0.08)',
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255,255,255,0.05) inset',
    padding: 24,
    display: 'flex',
    flexDirection: 'column',
    gap: 24,
    fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
    overflowY: 'auto',
  };

  const sectionLabelStyle: React.CSSProperties = {
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: 'rgba(255, 255, 255, 0.5)',
    marginBottom: 10,
  };

  const buttonBaseStyle: React.CSSProperties = {
    padding: '10px 14px',
    fontSize: 13,
    fontFamily: 'inherit',
    cursor: 'pointer',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    borderRadius: 10,
    color: '#e8eaed',
    transition: 'background 0.15s ease, border-color 0.15s ease',
  };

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

      {/* Right-side dashboard: status, LOD, topology threshold */}
      <aside style={dashboardPanelStyle} data-testid="dashboard">
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: '#fff', letterSpacing: '-0.02em' }}>
            CIVA Reduction
          </h2>
          <p style={{ margin: '8px 0 0', fontSize: 13, color: 'rgba(255,255,255,0.65)', lineHeight: 1.4 }}>
            {statusMessage}
          </p>
        </div>

        {volumeStatus === 'loaded' && (
          <>
            {volumeStats && (
              <div style={{ flex: '0 0 auto' }}>
                <div style={sectionLabelStyle}>Volume specs</div>
                <div
                  style={{
                    fontSize: 12,
                    color: 'rgba(255,255,255,0.85)',
                    lineHeight: 1.6,
                    fontFamily: 'ui-monospace, monospace',
                  }}
                >
                  <div>
                    <span style={{ color: 'rgba(255,255,255,0.5)' }}>Resolution</span>{' '}
                    {volumeStats.dimensions[0]} × {volumeStats.dimensions[1]} × {volumeStats.dimensions[2]}
                  </div>
                  <div>
                    <span style={{ color: 'rgba(255,255,255,0.5)' }}>Spacing</span>{' '}
                    {volumeStats.spacing[0].toFixed(2)} × {volumeStats.spacing[1].toFixed(2)} ×{' '}
                    {volumeStats.spacing[2].toFixed(2)}
                  </div>
                  <div>
                    <span style={{ color: 'rgba(255,255,255,0.5)' }}>Voxels</span>{' '}
                    {volumeStats.voxelCount >= 1e6
                      ? `${(volumeStats.voxelCount / 1e6).toFixed(1)}M`
                      : volumeStats.voxelCount >= 1e3
                        ? `${(volumeStats.voxelCount / 1e3).toFixed(1)}K`
                        : volumeStats.voxelCount.toLocaleString()}
                  </div>
                  <div>
                    <span style={{ color: 'rgba(255,255,255,0.5)' }}>Load time</span>{' '}
                    {volumeStats.loadTimeMs >= 1000
                      ? `${(volumeStats.loadTimeMs / 1000).toFixed(2)} s`
                      : `${Math.round(volumeStats.loadTimeMs)} ms`}
                  </div>
                </div>
              </div>
            )}

            <div style={{ flex: '0 0 auto' }}>
              <div style={sectionLabelStyle}>Level of detail</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {(['full', 'high', 'medium', 'low'] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => store.setLodLevel(level)}
                    style={{
                      ...buttonBaseStyle,
                      background: lodLevel === level
                        ? 'rgba(99, 102, 241, 0.35)'
                        : 'rgba(255, 255, 255, 0.06)',
                      borderColor: lodLevel === level ? 'rgba(99, 102, 241, 0.5)' : 'rgba(255, 255, 255, 0.12)',
                    }}
                    data-testid={`lod-${level}`}
                  >
                    {level === 'full' ? 'Full' : level.charAt(0).toUpperCase() + level.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ flex: '0 0 auto' }}>
              <div style={sectionLabelStyle}>Topology threshold</div>
              <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13, marginBottom: 8 }}>
                Sublevel-set filter: <strong>{topologyThreshold}</strong>
              </div>
              <input
                type="range"
                min={THRESHOLD_MIN}
                max={THRESHOLD_MAX}
                step={1}
                value={topologyThreshold}
                onChange={(e) => store.setTopologyThreshold(Number(e.target.value))}
                style={{
                  width: '100%',
                  cursor: 'pointer',
                  accentColor: 'rgb(99, 102, 241)',
                  height: 8,
                }}
                data-testid="topology-threshold-slider"
              />
            </div>
          </>
        )}
      </aside>
    </div>
  );
};
