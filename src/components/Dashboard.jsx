import { Settings, Eye, Accessibility, Activity, Award } from 'lucide-react';

/**
 * Dashboard shows current posture details, detected faces/ages, and model controls.
 */
export default function Dashboard({
  currentPose = 'Standing',
  handGesture = '',
  detectedFaces = [],
  config = {},
  onConfigChange,
  backend = 'webgl',
  onBackendChange,
  isModelLoading = false
}) {
  const getPoseIcon = (pose) => {
    switch (pose) {
      case 'Standing':
        return <Accessibility size={28} style={{ color: 'var(--success)' }} />;
      case 'Sitting':
        return <Accessibility size={28} style={{ color: 'var(--warning)', transform: 'rotate(90deg)' }} />;
      case 'Walking':
        return <Activity size={28} style={{ color: 'var(--primary)' }} />;
      case 'Upper Body Only':
        return <Accessibility size={28} style={{ color: '#a5b4fc', opacity: 0.8 }} />;
      default:
        return <Accessibility size={28} style={{ color: '#64748b' }} />;
    }
  };

  const getPoseColor = (pose) => {
    switch (pose) {
      case 'Standing': return 'var(--success)';
      case 'Sitting': return 'var(--warning)';
      case 'Walking': return 'var(--primary)';
      case 'Upper Body Only': return '#818cf8';
      default: return '#64748b';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* 1. CURRENT STATE READOUT */}
      <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div>
          <h4 style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Current Posture</h4>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.5rem' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              background: 'rgba(255,255,255,0.03)',
              border: `1px solid rgba(255,255,255,0.05)`
            }}>
              {getPoseIcon(currentPose)}
            </div>
            <div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#ffffff', fontFamily: 'var(--font-title)' }}>
                {currentPose}
              </div>
              <div style={{ fontSize: '0.75rem', color: getPoseColor(currentPose), fontWeight: 600 }}>
                Status Active
              </div>
            </div>
          </div>
        </div>

        {handGesture && (
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '0.5rem', 
            padding: '0.5rem 0.75rem', 
            background: 'rgba(251, 191, 36, 0.08)', 
            border: '1px solid rgba(251, 191, 36, 0.2)',
            borderRadius: '8px'
          }}>
            <Award size={16} style={{ color: 'var(--warning)' }} />
            <span style={{ fontSize: '0.8125rem', color: '#fbbf24', fontWeight: 500 }}>
              Gesture: {handGesture}
            </span>
          </div>
        )}
      </div>

      {/* 2. AGE & FACE DETECTOR READOUT */}
      <div className="glass-panel" style={{ padding: '1.25rem' }}>
        <h4 style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.75rem' }}>
          Detected Faces ({detectedFaces.length})
        </h4>

        {detectedFaces.length === 0 ? (
          <div style={{ fontSize: '0.8125rem', color: '#64748b', padding: '0.5rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Eye size={14} style={{ opacity: 0.5 }} />
            No faces in frame.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {detectedFaces.map((face, idx) => (
              <div 
                key={idx} 
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'space-between',
                  padding: '0.5rem 0.75rem',
                  background: 'rgba(255,255,255,0.02)',
                  borderRadius: '8px',
                  border: '1px solid var(--border-card)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <div style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    background: 'rgba(6, 182, 212, 0.1)',
                    border: '1px solid rgba(6, 182, 212, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.75rem',
                    color: '#22d3ee',
                    fontWeight: 700
                  }}>
                    #{idx + 1}
                  </div>
                  <div>
                    <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#ffffff' }}>
                      Age: ~{Math.round(face.age)} yrs
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'capitalize' }}>
                      Gender: {face.gender || 'unknown'}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <span className="badge badge-secondary" style={{ fontSize: '0.65rem' }}>
                    {(face.genderScore * 100).toFixed(0)}% Match
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. MODEL CONFIGURATION */}
      <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid var(--border-card)', paddingBottom: '0.5rem' }}>
          <Settings size={16} style={{ color: '#94a3b8' }} />
          <h4 style={{ fontSize: '0.875rem', fontWeight: 600, color: '#ffffff' }}>Configuration</h4>
        </div>

        {/* Backend selection */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
          <label style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>TensorFlow Backend</label>
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: '1fr 1fr 1fr', 
            gap: '0.375rem', 
            background: 'rgba(0,0,0,0.2)', 
            padding: '2px', 
            borderRadius: '8px',
            border: '1px solid var(--border-card)'
          }}>
            {['webgl', 'wasm', 'cpu'].map((b) => (
              <button
                key={b}
                disabled={isModelLoading}
                onClick={() => onBackendChange(b)}
                style={{
                  padding: '0.375rem 0',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  background: backend === b ? 'var(--primary)' : 'transparent',
                  color: backend === b ? '#ffffff' : '#64748b',
                  transition: 'var(--transition-smooth)'
                }}
              >
                {b}
              </button>
            ))}
          </div>
        </div>

        {/* Feature Switches */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.25rem' }}>
          {/* Face Detection */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#ffffff' }}>Face Detection</div>
              <div style={{ fontSize: '0.6875rem', color: '#64748b' }}>Locate human faces</div>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={config.face}
                onChange={(e) => onConfigChange('face', e.target.checked)}
                disabled={isModelLoading}
              />
              <span className="slider"></span>
            </label>
          </div>

          {/* Age Estimation */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#ffffff' }}>Age & Gender Estimation</div>
              <div style={{ fontSize: '0.6875rem', color: '#64748b' }}>Predict age/gender from faces</div>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={config.age}
                onChange={(e) => onConfigChange('age', e.target.checked)}
                disabled={isModelLoading || !config.face}
              />
              <span className="slider"></span>
            </label>
          </div>

          {/* Pose Detection */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#ffffff' }}>Full Body Pose Detection</div>
              <div style={{ fontSize: '0.6875rem', color: '#64748b' }}>Track skeleton keypoints</div>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={config.body}
                onChange={(e) => onConfigChange('body', e.target.checked)}
                disabled={isModelLoading}
              />
              <span className="slider"></span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
