/**
 * Pose classification utility for real-time body tracking.
 * Classifies body movements into: Standing, Sitting, Walking, and Hand Raised.
 */

// Helper to extract clean coordinates and confidence score from a keypoint
// @vladmandic/human BodyKeypoint has: { part, position: [x, y, z?], positionRaw, score }
export const getCoords = (kp) => {
  if (!kp) return null;
  let x = 0;
  let y = 0;
  
  if (kp.position) {
    // Primary path: vladmandic/human uses position as array [x, y] or [x, y, z]
    if (Array.isArray(kp.position)) {
      x = kp.position[0] || 0;
      y = kp.position[1] || 0;
    } else {
      x = kp.position.x || 0;
      y = kp.position.y || 0;
    }
  } else if (kp.x !== undefined && kp.y !== undefined) {
    // Fallback: some models/versions put x/y directly on keypoint
    x = kp.x;
    y = kp.y;
  }

  return { x, y, score: kp.score || 0 };
};

// Calculate distance between two 2D points
export const distance = (p1, p2) => Math.hypot(p1.x - p2.x, p1.y - p2.y);

// Calculate angle ABC at joint B in degrees
export const calculateAngle = (a, b, c) => {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  
  const dotProduct = v1.x * v2.x + v1.y * v2.y;
  const mag1 = Math.hypot(v1.x, v1.y);
  const mag2 = Math.hypot(v2.x, v2.y);
  
  if (mag1 === 0 || mag2 === 0) return 180;
  
  const cosTheta = dotProduct / (mag1 * mag2);
  const clamped = Math.max(-1, Math.min(1, cosTheta));
  return (Math.acos(clamped) * 180) / Math.PI;
};

/**
 * Classifies a pose based on detected keypoints and history.
 * @param {Array} keypoints - Array of keypoint objects from Human library body result
 * @param {Array} history - Sliding history of previous frames
 * @returns {Object} - { action: string, details: Object }
 */
export const classifyPose = (keypoints, history = [], prevAction = 'Standing') => {
  if (!keypoints || keypoints.length === 0) {
    return { action: 'Unknown', details: { reason: 'No skeleton detected' } };
  }

  // Map keypoints by part name for easy access
  const kpMap = {};
  keypoints.forEach(kp => {
    if (kp.part) {
      kpMap[kp.part] = getCoords(kp);
    }
  });

  const nose = kpMap['nose'];
  const lShoulder = kpMap['leftShoulder'];
  const rShoulder = kpMap['rightShoulder'];
  const lWrist = kpMap['leftWrist'];
  const rWrist = kpMap['rightWrist'];
  const lHip = kpMap['leftHip'];
  const rHip = kpMap['rightHip'];
  const lKnee = kpMap['leftKnee'];
  const rKnee = kpMap['rightKnee'];
  const lAnkle = kpMap['leftAnkle'];
  const rAnkle = kpMap['rightAnkle'];

  // 1. Establish reference scale (Body Height)
  let bodyHeight = 200; // default backup value

  if (nose && nose.score > 0.4 && lHip && rHip && lHip.score > 0.4 && rHip.score > 0.4) {
    const midHipY = (lHip.y + rHip.y) / 2;
    const midHipX = (lHip.x + rHip.x) / 2;
    bodyHeight = distance(nose, { x: midHipX, y: midHipY });
  } else if (lShoulder && rShoulder && lShoulder.score > 0.4 && rShoulder.score > 0.4) {
    // Backup scale using shoulder width
    bodyHeight = distance(lShoulder, rShoulder) * 2.5; 
  }

  // 2. Identify Hand Raised Gesture
  let handRaisedText = '';
  const leftHandValid = lWrist && lWrist.score > 0.4 && lShoulder && lShoulder.score > 0.4;
  const rightHandValid = rWrist && rWrist.score > 0.4 && rShoulder && rShoulder.score > 0.4;

  const leftHandRaised = leftHandValid && (lWrist.y < lShoulder.y - 0.08 * bodyHeight);
  const rightHandRaised = rightHandValid && (rWrist.y < rShoulder.y - 0.08 * bodyHeight);

  if (leftHandRaised && rightHandRaised) {
    handRaisedText = 'Both Hands Raised';
  } else if (leftHandRaised) {
    handRaisedText = 'Left Hand Raised';
  } else if (rightHandRaised) {
    handRaisedText = 'Right Hand Raised';
  }

  // 3. Classify Sitting vs Standing
  // Verify lower body visibility
  const hipsVisible = lHip && rHip && lHip.score > 0.35 && rHip.score > 0.35;
  const kneesVisible = lKnee && rKnee && lKnee.score > 0.35 && rKnee.score > 0.35;

  let postureState;
  let leftKneeAngle = 180;
  let rightKneeAngle = 180;
  let leftHipAngle = 180;
  let rightHipAngle = 180;

  if (hipsVisible && kneesVisible) {
    // Calculate angles
    if (lAnkle && lAnkle.score > 0.3) {
      leftKneeAngle = calculateAngle(lHip, lKnee, lAnkle);
    }
    if (rAnkle && rAnkle.score > 0.3) {
      rightKneeAngle = calculateAngle(rHip, rKnee, rAnkle);
    }
    if (lShoulder && lShoulder.score > 0.3) {
      leftHipAngle = calculateAngle(lShoulder, lHip, lKnee);
    }
    if (rShoulder && rShoulder.score > 0.3) {
      rightHipAngle = calculateAngle(rShoulder, rHip, rKnee);
    }

    // Determine posture using hysteresis thresholds
    const leftLegBent = leftKneeAngle < 135 && leftHipAngle < 135;
    const rightLegBent = rightKneeAngle < 135 && rightHipAngle < 135;
    const leftLegStraight = leftKneeAngle > 155 && leftHipAngle > 150;
    const rightLegStraight = rightKneeAngle > 155 && rightHipAngle > 150;

    if (leftLegBent || rightLegBent) {
      postureState = 'Sitting';
    } else if (leftLegStraight && rightLegStraight) {
      postureState = 'Standing';
    } else {
      // Hysteresis: preserve previous state if in the gray area
      postureState = (prevAction === 'Sitting' || prevAction === 'Standing') ? prevAction : 'Standing';
    }
  } else {
    // Upper body only visible
    postureState = 'Upper Body Only';
  }

  // 4. Classify Walking (Dynamic Movement while Standing)
  let isWalking = false;
  let motionMetrics = { xRange: 0, ankleDev: 0 };

  if (postureState === 'Standing' && history && history.length >= 10) {
    // Extract recent hip and ankle positions
    const hipXHistory = history.map(h => h.hipX).filter(x => x !== undefined);
    const ankleDistHistory = history.map(h => h.ankleDistance).filter(d => d !== undefined);

    if (hipXHistory.length >= 5) {
      const minHipX = Math.min(...hipXHistory);
      const maxHipX = Math.max(...hipXHistory);
      const hipDisplacement = (maxHipX - minHipX) / bodyHeight; // normalized

      let ankleDisplacement = 0;
      if (ankleDistHistory.length >= 5) {
        const minAnkleDist = Math.min(...ankleDistHistory);
        const maxAnkleDist = Math.max(...ankleDistHistory);
        ankleDisplacement = (maxAnkleDist - minAnkleDist) / bodyHeight;
      }

      motionMetrics = { xRange: hipDisplacement, ankleDev: ankleDisplacement };

      // Walking triggers:
      // - Significant lateral movement of hips (walking across camera)
      // - Stepping movement in place (ankle distance changes cyclically)
      if (hipDisplacement > 0.045 || ankleDisplacement > 0.08) {
        isWalking = true;
      }
    }
  }

  // Combine actions priority:
  // 1. Hand Raised (can happen during standing, sitting, or walking)
  // 2. Walking
  // 3. Sitting / Standing / Upper Body Only
  let finalAction = postureState;
  if (postureState === 'Standing' && isWalking) {
    finalAction = 'Walking';
  }
  
  return {
    action: finalAction,
    handGesture: handRaisedText,
    details: {
      posture: postureState,
      handRaised: handRaisedText !== '',
      isWalking,
      bodyHeight,
      angles: {
        leftKnee: Math.round(leftKneeAngle),
        rightKnee: Math.round(rightKneeAngle),
        leftHip: Math.round(leftHipAngle),
        rightHip: Math.round(rightHipAngle)
      },
      motionMetrics
    }
  };
};
