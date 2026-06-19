import { useState, useEffect, useRef, useCallback } from 'react';
import { Human } from '@vladmandic/human';
import { Eye } from 'lucide-react';
import CameraFeed from './components/CameraFeed';
import Dashboard from './components/Dashboard';
import FpsTracker from './components/FpsTracker';
import ActivityLog from './components/ActivityLog';
import { classifyPose } from './utils/poseClassifier';

export default function App() {
  // 1. Core Model States
  const [humanInstance, setHumanInstance] = useState(null);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [loadStep, setLoadStep] = useState('Initializing neural networks...');
  const [backendState, setBackendState] = useState('webgl');

  // 2. Feature toggles
  const [config, setConfig] = useState({
    face: true,
    age: true,
    body: true
  });

  // 3. Inference metrics and results
  const [fps, setFps] = useState(0);
  const [latency, setLatency] = useState(0);
  const [fpsHistory, setFpsHistory] = useState([]);
  
  const [currentPose, setCurrentPose] = useState('Standing');
  const [handGesture, setHandGesture] = useState('');
  const [detectedFaces, setDetectedFaces] = useState([]);
  
  // 4. Activity Logs
  const [logs, setLogs] = useState([]);

  // Refs for tracking changes across frames to avoid log spamming
  const humanRef = useRef(null);
  const prevPoseRef = useRef('Standing');
  const prevGestureRef = useRef('');
  const prevFaceCountRef = useRef(0);
  const initialConfigRef = useRef(config);

  const addLog = (type, message) => {
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLogs((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        type,
        message,
        timestamp
      }
    ].slice(-50)); // limit logs to last 50 items
  };

  // 5. Initialize the Vladmandic Human instance
  useEffect(() => {
    const initializeModels = async () => {
      setIsModelLoading(true);
      setLoadStep('Initializing TensorFlow.js...');
      
      try {
        const initConfig = {
          backend: backendState,
          modelBasePath: 'https://cdn.jsdelivr.net/npm/@vladmandic/human/models/',
          filter: { enabled: true, equalization: false },
          face: {
            enabled: initialConfigRef.current.face,
            detector: { rotation: true, maxDetected: 4 },
            mesh: { enabled: true },
            iris: { enabled: false },
            // description controls age + gender detection
            description: { enabled: initialConfigRef.current.face && initialConfigRef.current.age },
            emotion: { enabled: true },
          },
          body: { enabled: initialConfigRef.current.body },
          hand: { enabled: false },
          object: { enabled: false },
          gesture: { enabled: true }
        };

        const h = new Human(initConfig);

        // Bind loader events to inform user of weights download status
        h.events.addEventListener('load', () => {
          setLoadStep(`Downloading weights from CDN...`);
        });

        h.events.addEventListener('warmup', () => {
          setLoadStep(`Warming up WebGL shaders...`);
        });

        // Start model loading
        await h.load();
        
        // Warm up WebGL shaders by running a dummy detection to prevent video frame hiccups
        setLoadStep('Warming up graphics engine (dry-run)...');
        const warmupImage = new ImageData(50, 50);
        await h.detect(warmupImage);

        humanRef.current = h;
        setHumanInstance(h);
        setIsModelLoading(false);
        setLoadStep('Ready');
        
        addLog('system', `AI models initialized on ${backendState.toUpperCase()} backend`);
      } catch (err) {
        console.error('Error during Human initialization:', err);
        addLog('error', `Initialization failed: ${err.message}`);
        
        // Fallback to CPU backend if WebGL fails
        if (backendState !== 'cpu') {
          addLog('system', 'Attempting CPU backend fallback...');
          setBackendState('cpu');
        } else {
          setLoadStep(`Initialization failed: ${err.message}. Please reload.`);
        }
      }
    };

    initializeModels();
  }, [backendState]);

  // 6. Handle UI control updates
  const handleConfigChange = (key, value) => {
    setConfig((prev) => {
      const updated = { ...prev, [key]: value };
      
      // If face is turned off, age estimation must be disabled too
      if (key === 'face' && !value) {
        updated.age = false;
      }

      // Update the active configuration in the running instance
      if (humanRef.current) {
        if (key === 'face') {
          humanRef.current.config.face.enabled = value;
          // description sub-model controls age + gender
          if (humanRef.current.config.face.description) {
            humanRef.current.config.face.description.enabled = value && updated.age;
          }
        } else if (key === 'age') {
          // age/gender is controlled via face.description
          if (humanRef.current.config.face.description) {
            humanRef.current.config.face.description.enabled = value;
          }
        } else if (key === 'body') {
          humanRef.current.config.body.enabled = value;
        }
      }

      addLog('system', `${key.toUpperCase()} detector ${value ? 'Enabled' : 'Disabled'}`);
      return updated;
    });
  };

  const handleBackendChange = (newBackend) => {
    setBackendState(newBackend);
  };

  // 7. Callbacks from CameraFeed loop
  const handlePoseDetected = useCallback((keypoints, history) => {
    const classification = classifyPose(keypoints, history, prevPoseRef.current);
    
    const newPose = classification.action;
    const newGesture = classification.handGesture;

    // Log changes in body postures (e.g. Standing -> Sitting)
    if (newPose !== prevPoseRef.current && newPose !== 'Unknown') {
      addLog('pose', `Posture changed to: ${newPose}`);
      prevPoseRef.current = newPose;
    }

    // Log hand gestures (e.g. Left hand raised)
    if (newGesture !== prevGestureRef.current) {
      if (newGesture) {
        addLog('gesture', `${newGesture} detected`);
      } else {
        addLog('gesture', `Hand gesture reset`);
      }
      prevGestureRef.current = newGesture;
    }

    setCurrentPose(newPose);
    setHandGesture(newGesture);
  }, []);

  const handleFacesDetected = useCallback((faces) => {
    const faceCount = faces.length;
    
    // Log new face occurrences
    if (faceCount !== prevFaceCountRef.current) {
      if (faceCount > prevFaceCountRef.current) {
        const added = faceCount - prevFaceCountRef.current;
        addLog('face', `${added} new face${added > 1 ? 's' : ''} detected in frame`);
      }
      prevFaceCountRef.current = faceCount;
    }

    // Capture age estimates and update
    const faceLogs = faces.map(f => ({
      age: f.age,
      gender: f.gender,
      genderScore: f.genderScore || 1
    }));
    setDetectedFaces(faceLogs);
  }, []);

  const handleFpsUpdated = useCallback((currentFps, currentLatency) => {
    setFps(currentFps);
    setLatency(currentLatency);
    setFpsHistory((prev) => [...prev, currentFps].slice(-30));
  }, []);

  return (
    <div className="app-container">
      
      {/* 1. Header Area */}
      <header className="app-header glass-panel">
        <div className="app-title-wrapper">
          <Eye className="app-logo" size={28} />
          <div>
            <h1 className="app-title">AURA Tracker</h1>
            <div className="app-subtitle">Real-time Face & Body Analytics</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span className="badge badge-primary">V1.0</span>
          {!isModelLoading && (
            <span className="badge badge-success" style={{ animation: 'pulse-glow 1.5s infinite ease' }}>
              Online
            </span>
          )}
        </div>
      </header>

      {/* 2. Main Workspace Layout */}
      <main className="main-layout">
        
        {/* Left Column: Cam Feed */}
        <section>
          <CameraFeed
            human={humanInstance}
            isModelLoading={isModelLoading}
            loadStep={loadStep}
            onPoseDetected={handlePoseDetected}
            onFacesDetected={handleFacesDetected}
            onFpsUpdated={handleFpsUpdated}
            isFaceEnabled={config.face}
            isBodyEnabled={config.body}
          />
        </section>

        {/* Right Column: Widgets / Log Panel */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <FpsTracker 
            fps={fps} 
            latency={latency} 
            history={fpsHistory} 
          />
          
          <Dashboard
            currentPose={currentPose}
            handGesture={handGesture}
            detectedFaces={detectedFaces}
            config={config}
            onConfigChange={handleConfigChange}
            backend={backendState}
            onBackendChange={handleBackendChange}
            isModelLoading={isModelLoading}
          />
          
          <ActivityLog 
            logs={logs} 
            onClear={() => setLogs([])} 
          />
        </section>

      </main>
    </div>
  );
}
