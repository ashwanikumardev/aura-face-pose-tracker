import { useRef, useEffect, useState } from 'react';
import { Camera, CameraOff, Loader2 } from 'lucide-react';
import { drawFaces, drawSkeleton } from '../utils/canvasHelper';
import { getCoords } from '../utils/poseClassifier';

/**
 * CameraFeed controls the webcam hardware, handles the requestAnimationFrame inference loop,
 * and renders the overlay canvas.
 */
export default function CameraFeed({
  human,
  isModelLoading,
  loadStep = 'Initializing...',
  onPoseDetected,
  onFacesDetected,
  onFpsUpdated,
  isFaceEnabled = true,
  isBodyEnabled = true
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const requestRef = useRef(null);
  const lastFrameTimeRef = useRef(null);
  const historyRef = useRef([]); // sliding window history for walking classification
  const trailsRef = useRef({
    nose: [],
    leftShoulder: [], rightShoulder: [],
    leftElbow: [], rightElbow: [],
    leftWrist: [], rightWrist: [],
    leftHip: [], rightHip: [],
    leftKnee: [], rightKnee: [],
    leftAnkle: [], rightAnkle: []
  });
  const debugLoggedRef = useRef(false);

  const [hasCameraAccess, setHasCameraAccess] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [isActive, setIsActive] = useState(true);

  // 1. Initialize and manage camera stream
  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
          frameRate: { ideal: 30 }
        },
        audio: false
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setHasCameraAccess(true);
      }
    } catch (err) {
      console.error('Error opening webcam:', err);
      setHasCameraAccess(false);
      setCameraError(
        err.name === 'NotAllowedError'
          ? 'Camera access denied by user. Please allow camera permissions.'
          : 'Webcam not found or busy. Check connections and other applications.'
      );
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject;
      const tracks = stream.getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
      setHasCameraAccess(false);
    }
  };

  // Toggle active stream state
  useEffect(() => {
    let active = true;
    if (isActive && !isModelLoading) {
      Promise.resolve().then(() => {
        if (active) startCamera();
      });
    } else {
      stopCamera();
    }
    return () => {
      active = false;
      stopCamera();
    };
  }, [isActive, isModelLoading]);

  // 2. Core Detection Loop
  useEffect(() => {
    if (isModelLoading || !hasCameraAccess || !human || !isActive) {
      if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
        requestRef.current = null;
      }
      return;
    }

    const detectFrame = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (!video || !canvas || !human) {
        requestRef.current = requestAnimationFrame(detectFrame);
        return;
      }

      // Check if video is loaded and playing
      if (video.paused || video.ended || video.readyState < 2) {
        requestRef.current = requestAnimationFrame(detectFrame);
        return;
      }

      // Sync canvas dimensions
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const startTime = performance.now();

      // Trigger TensorFlow.js models wrapper inference
      const result = await human.detect(video);
      
      const latency = performance.now() - startTime;

      // FPS tracking
      const now = performance.now();
      if (lastFrameTimeRef.current) {
        const delta = now - lastFrameTimeRef.current;
        const currentFps = 1000 / delta;
        onFpsUpdated(currentFps, latency);
      }
      lastFrameTimeRef.current = now;

      // ═══════════════════════════════════════════════════════════
      // DRAWING PHASE — use library's built-in draw as primary,
      // then layer our custom motion trails on top
      // ═══════════════════════════════════════════════════════════

      // 1. Use the library's built-in draw for skeleton + face (proven to work)
      try {
        await human.draw.all(canvas, result, {
          drawBoxes: true,
          drawLabels: true,
          drawPoints: true,
          drawPolygons: true,
          drawGestures: true,
          drawGaze: false,
          lineWidth: 3,
          pointSize: 4,
          color: 'rgba(129, 140, 248, 0.9)',
          labelColor: '#ffffff',
          shadowColor: 'rgba(99, 102, 241, 0.5)',
          font: '600 12px "Outfit", system-ui, sans-serif',
          faceLabels: 'Age: [age] | [gender] [genderScore]%',
          bodyLabels: '[score]%',
          bodyPartLabels: '[part]',
        });
      } catch (drawErr) {
        // Fallback: use our custom drawing if built-in fails
        if (isFaceEnabled && result.face) {
          drawFaces(ctx, result.face);
        }
        if (isBodyEnabled && result.body && result.body[0]) {
          drawSkeleton(ctx, result.body[0].keypoints, null);
        }
      }

      // 2. Draw our custom motion trails ON TOP of the library rendering
      if (isBodyEnabled && result.body && result.body[0]) {
        const keypoints = result.body[0].keypoints;

        // One-time debug log
        if (!debugLoggedRef.current && keypoints.length > 0) {
          console.log('[AURA Debug] Body keypoint[0]:', JSON.stringify(keypoints[0]));
          console.log('[AURA Debug] Total keypoints:', keypoints.length);
          debugLoggedRef.current = true;
        }

        const kpMap = {};
        keypoints.forEach(k => { if (k.part) kpMap[k.part] = getCoords(k); });

        // Track ALL body parts in trailsRef
        const allTrackedParts = Object.keys(trailsRef.current);
        allTrackedParts.forEach(part => {
          const kp = kpMap[part];
          if (kp && kp.score > 0.3) {
            trailsRef.current[part].push({ x: kp.x, y: kp.y, t: Date.now() });
            if (trailsRef.current[part].length > 20) {
              trailsRef.current[part].shift();
            }
          } else {
            if (trailsRef.current[part].length > 0) {
              trailsRef.current[part].shift();
            }
          }
        });

        // Draw motion trails and skeleton (drawSkeleton now handles trails internally in canvasHelper)
        // Note: the library's draw.all is handling the main skeleton, so we just use drawSkeleton for trails and labels
        drawSkeleton(ctx, keypoints, trailsRef.current);
      } else {
        // Decay trails if no body
        Object.keys(trailsRef.current).forEach(part => {
          if (trailsRef.current[part].length > 0) {
            trailsRef.current[part].shift();
          }
        });
      }

      // 3. On-screen status HUD (top-left of canvas)
      const faceCount = result.face ? result.face.length : 0;
      const bodyCount = result.body ? result.body.length : 0;
      ctx.font = '600 11px "Outfit", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      
      const hudLines = [
        `Faces: ${faceCount}`,
        `Bodies: ${bodyCount}`,
        `Canvas: ${canvas.width}×${canvas.height}`,
      ];
      
      hudLines.forEach((line, i) => {
        const y = 8 + i * 16;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(4, y - 2, ctx.measureText(line).width + 10, 15);
        ctx.fillStyle = faceCount > 0 || bodyCount > 0 ? '#00e5ff' : '#f87171';
        ctx.fillText(line, 8, y);
      });
      
      ctx.textBaseline = 'alphabetic';

      // Handle Pose Classification and history
      if (isBodyEnabled && result.body && result.body[0]) {
        const keypoints = result.body[0].keypoints;
        const kpMap = {};
        keypoints.forEach(k => { if (k.part) kpMap[k.part] = getCoords(k); });
        
        const lHip = kpMap['leftHip'];
        const rHip = kpMap['rightHip'];
        const lAnkle = kpMap['leftAnkle'];
        const rAnkle = kpMap['rightAnkle'];
        
        let hipX = undefined;
        let ankleDistance = undefined;

        if (lHip && rHip && lHip.score > 0.4 && rHip.score > 0.4) {
          hipX = (lHip.x + rHip.x) / 2;
        }
        if (lAnkle && rAnkle && lAnkle.score > 0.4 && rAnkle.score > 0.4) {
          ankleDistance = Math.abs(lAnkle.x - rAnkle.x);
        }

        // Add coordinates to history and maintain sliding window size (last 15 frames)
        const currentHistory = [...historyRef.current, { hipX, ankleDistance }];
        if (currentHistory.length > 15) {
          currentHistory.shift();
        }
        historyRef.current = currentHistory;

        onPoseDetected(keypoints, historyRef.current);
      } else {
        historyRef.current = [];
        onPoseDetected(null, []);
      }

      // Propagate face detections to parent component
      if (isFaceEnabled && result.face) {
        onFacesDetected(result.face);
      } else {
        onFacesDetected([]);
      }

      requestRef.current = requestAnimationFrame(detectFrame);
    };

    // Begin loop
    requestRef.current = requestAnimationFrame(detectFrame);

    return () => {
      if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
        requestRef.current = null;
      }
    };
  }, [hasCameraAccess, human, isActive, isFaceEnabled, isBodyEnabled, isModelLoading, onFacesDetected, onFpsUpdated, onPoseDetected]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      
      {/* Webcam Frame Container */}
      <div 
        className="glass-panel pulse-border" 
        style={{ 
          position: 'relative', 
          aspectRatio: '4/3', 
          width: '100%', 
          overflow: 'hidden',
          background: '#030712',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '16px',
          border: '1px solid rgba(255,255,255,0.05)'
        }}
      >
        {/* 1. Loading Models Overlay */}
        {isModelLoading && (
          <div style={{
            position: 'absolute',
            zIndex: 10,
            inset: 0,
            background: 'rgba(7, 10, 19, 0.95)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1rem'
          }}>
            <Loader2 className="app-logo" size={48} style={{ animation: 'spin 1.5s linear infinite' }} />
            <div style={{ textAlign: 'center' }}>
              <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-title)' }}>Loading Neural Networks</h3>
              <p style={{ fontSize: '0.875rem', color: '#64748b', marginTop: '0.25rem' }}>{loadStep}</p>
            </div>
            <style>{`
              @keyframes spin {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
              }
            `}</style>
          </div>
        )}

        {/* 2. Camera Access Denied Error */}
        {!isModelLoading && cameraError && (
          <div style={{
            position: 'absolute',
            zIndex: 9,
            inset: 0,
            padding: '2rem',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1rem',
            textAlign: 'center'
          }}>
            <CameraOff size={48} style={{ color: 'var(--danger)' }} />
            <div>
              <h3 style={{ fontSize: '1.125rem' }}>Camera Error</h3>
              <p style={{ fontSize: '0.875rem', color: '#94a3b8', maxWidth: '300px', marginTop: '0.25rem' }}>
                {cameraError}
              </p>
            </div>
            <button className="btn btn-primary" onClick={startCamera} style={{ marginTop: '0.5rem' }}>
              Retry Access
            </button>
          </div>
        )}

        {/* 3. Stream Paused Message */}
        {!isModelLoading && !isActive && (
          <div style={{
            position: 'absolute',
            zIndex: 8,
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.75rem'
          }}>
            <CameraOff size={36} style={{ color: '#64748b' }} />
            <p style={{ fontSize: '0.875rem', color: '#64748b' }}>Camera feed is paused</p>
          </div>
        )}

        {/* 4. Active Elements (Video and Overlay Canvas) */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: 'scaleX(-1)' // Mirror effect
          }}
        />
        <canvas
          ref={canvasRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: 'scaleX(-1)', // Mirror coordinates to align with video
            pointerEvents: 'none'
          }}
        />
      </div>

      {/* Camera Stream Controller Bar */}
      {!isModelLoading && !cameraError && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: isActive && hasCameraAccess ? 'var(--success)' : '#475569',
              boxShadow: isActive && hasCameraAccess ? '0 0 8px var(--success)' : 'none'
            }} />
            <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 500 }}>
              {isActive && hasCameraAccess ? 'Feed Active' : 'Feed Idle'}
            </span>
          </div>

          <button 
            className={`btn ${isActive ? 'btn-secondary' : 'btn-primary'}`} 
            onClick={() => setIsActive(!isActive)}
          >
            {isActive ? (
              <>
                <CameraOff size={16} /> Pause Camera
              </>
            ) : (
              <>
                <Camera size={16} /> Resume Camera
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
