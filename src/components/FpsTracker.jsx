import { Cpu, Activity } from 'lucide-react';

/**
 * FpsTracker displays the current frames per second (FPS) and model execution latency.
 * Includes a real-time sparkline graph showing the performance trend.
 * 
 * @param {number} fps - Current frames per second
 * @param {number} latency - Inference time of the model in milliseconds
 * @param {Array<number>} history - History of past FPS values
 */
export default function FpsTracker({ fps = 0, latency = 0, history = [] }) {
  // Determine color scheme based on current FPS
  let colorClass = 'badge-success';
  let colorHex = 'var(--success)';
  if (fps < 15) {
    colorClass = 'badge-danger';
    colorHex = 'var(--danger)';
  } else if (fps < 24) {
    colorClass = 'badge-warning';
    colorHex = 'var(--warning)';
  }

  // Sparkline coordinates
  const graphWidth = 120;
  const graphHeight = 32;
  const maxFps = 60;

  const points = history.length > 1
    ? history
        .map((val, idx) => {
          const x = (idx / (history.length - 1)) * graphWidth;
          // Clamp val between 0 and maxFps, invert for screen Y (0 is top)
          const clampedVal = Math.max(0, Math.min(val, maxFps));
          const y = graphHeight - (clampedVal / maxFps) * (graphHeight - 4) - 2;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ')
    : '';

  return (
    <div className="glass-panel" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Activity size={18} style={{ color: colorHex }} />
          <h4 style={{ fontSize: '0.875rem', fontWeight: 600, color: '#94a3b8' }}>Performance</h4>
        </div>
        <span className={`badge ${colorClass}`}>{Math.round(fps)} FPS</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '0.25rem' }}>
        <div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, fontFamily: 'var(--font-title)', color: '#ffffff', lineHeight: 1 }}>
            {fps.toFixed(1)} <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#64748b' }}>fps</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.25rem' }}>
            <Cpu size={12} style={{ color: '#64748b' }} />
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Latency: {latency.toFixed(0)}ms</span>
          </div>
        </div>

        {/* Real-time Sparkline Graph */}
        <div style={{ height: `${graphHeight}px`, width: `${graphWidth}px` }}>
          {points ? (
            <svg width={graphWidth} height={graphHeight} style={{ overflow: 'visible' }}>
              <defs>
                <linearGradient id="fpsGlow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={colorHex} stopOpacity="0.4" />
                  <stop offset="100%" stopColor={colorHex} stopOpacity="0" />
                </linearGradient>
              </defs>
              {/* Fill area */}
              <path
                d={`M 0,${graphHeight} L ${points} L ${graphWidth},${graphHeight} Z`}
                fill="url(#fpsGlow)"
              />
              {/* Stroke line */}
              <polyline
                fill="none"
                stroke={colorHex}
                strokeWidth="2"
                points={points}
              />
            </svg>
          ) : (
            <div style={{ fontSize: '0.75rem', color: '#64748b', textAlign: 'right', lineHeight: `${graphHeight}px` }}>
              Stabilizing...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
