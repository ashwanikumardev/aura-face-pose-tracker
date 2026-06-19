import { useRef, useEffect } from 'react';
import { User, Eye, Activity, ShieldAlert, Award } from 'lucide-react';

/**
 * ActivityLog displays a rolling list of computer vision events (movement transitions, age detections, gestures).
 * 
 * @param {Array<Object>} logs - Array of log objects: { id, type, message, timestamp }
 * @param {Function} onClear - Callback to clear the activity log
 */
export default function ActivityLog({ logs = [], onClear }) {
  const listEndRef = useRef(null);

  // Auto-scroll to bottom as new events arrive
  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const getIcon = (type) => {
    switch (type) {
      case 'pose':
        return <Activity size={14} style={{ color: '#818cf8' }} />;
      case 'gesture':
        return <Award size={14} style={{ color: '#fbbf24' }} />;
      case 'face':
        return <User size={14} style={{ color: '#06b6d4' }} />;
      case 'system':
        return <Eye size={14} style={{ color: '#10b981' }} />;
      default:
        return <ShieldAlert size={14} style={{ color: '#f87171' }} />;
    }
  };

  const getLogBorderColor = (type) => {
    switch (type) {
      case 'pose': return 'rgba(129, 140, 248, 0.2)';
      case 'gesture': return 'rgba(251, 191, 36, 0.2)';
      case 'face': return 'rgba(6, 182, 212, 0.2)';
      case 'system': return 'rgba(16, 185, 129, 0.2)';
      default: return 'rgba(239, 68, 68, 0.2)';
    }
  };

  return (
    <div className="glass-panel" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', height: '320px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
        <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#ffffff' }}>Activity Log</h3>
        {logs.length > 0 && (
          <button 
            className="btn btn-secondary" 
            onClick={onClear}
            style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', borderRadius: '6px' }}
          >
            Clear
          </button>
        )}
      </div>

      <div 
        style={{ 
          flex: 1, 
          overflowY: 'auto', 
          display: 'flex', 
          flexDirection: 'column', 
          gap: '0.5rem',
          paddingRight: '0.25rem'
        }}
      >
        {logs.length === 0 ? (
          <div style={{ 
            flex: 1, 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            fontSize: '0.875rem', 
            color: '#64748b',
            textAlign: 'center',
            flexDirection: 'column',
            gap: '0.25rem'
          }}>
            <Eye size={24} style={{ opacity: 0.3 }} />
            <span>No events recorded.</span>
            <span style={{ fontSize: '0.75rem', opacity: 0.7 }}>Stand in front of the camera to start tracking.</span>
          </div>
        ) : (
          logs.map((log) => (
            <div 
              key={log.id} 
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '0.75rem', 
                padding: '0.5rem 0.75rem', 
                background: 'rgba(255, 255, 255, 0.02)',
                borderRadius: '8px',
                borderLeft: `3px solid ${getLogBorderColor(log.type)}`,
                transition: 'all 0.2s ease',
                fontSize: '0.8125rem'
              }}
            >
              <div 
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  width: '24px', 
                  height: '24px', 
                  borderRadius: '6px', 
                  background: 'rgba(255, 255, 255, 0.03)' 
                }}
              >
                {getIcon(log.type)}
              </div>
              <div style={{ flex: 1, color: '#e2e8f0' }}>{log.message}</div>
              <div style={{ fontSize: '0.75rem', color: '#475569', whiteSpace: 'nowrap' }}>
                {log.timestamp}
              </div>
            </div>
          ))
        )}
        <div ref={listEndRef} />
      </div>
    </div>
  );
}
