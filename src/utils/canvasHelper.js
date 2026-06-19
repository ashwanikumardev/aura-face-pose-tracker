/**
 * Custom canvas helper for premium overlays.
 * Renders: glowing skeleton, motion trails with direction, labeled joints, face boxes.
 */

import { getCoords } from './poseClassifier';

// ─── Color Palette ──────────────────────────────────────────────
const COLORS = {
  // Body region colors (HSL strings for alpha support)
  head:     { h: 180, s: 90, l: 50, hex: '#00e5ff' },   // Cyan
  arm:      { h: 260, s: 85, l: 65, hex: '#a78bfa' },   // Violet
  hand:     { h: 325, s: 90, l: 60, hex: '#f472b6' },   // Pink
  torso:    { h: 220, s: 80, l: 60, hex: '#6366f1' },   // Indigo
  leg:      { h: 45,  s: 90, l: 55, hex: '#f59e0b' },   // Amber
  foot:     { h: 150, s: 75, l: 50, hex: '#10b981' },   // Emerald
};

// Map each body part to a color region
const PART_COLOR_MAP = {
  nose: COLORS.head,
  leftEye: COLORS.head, rightEye: COLORS.head,
  leftEar: COLORS.head, rightEar: COLORS.head,
  leftShoulder: COLORS.torso, rightShoulder: COLORS.torso,
  leftElbow: COLORS.arm, rightElbow: COLORS.arm,
  leftWrist: COLORS.hand, rightWrist: COLORS.hand,
  leftHip: COLORS.torso, rightHip: COLORS.torso,
  leftKnee: COLORS.leg, rightKnee: COLORS.leg,
  leftAnkle: COLORS.foot, rightAnkle: COLORS.foot,
};

// Friendly display names
const PART_LABELS = {
  nose: 'Head',
  leftShoulder: 'L.Shoulder', rightShoulder: 'R.Shoulder',
  leftElbow: 'L.Elbow', rightElbow: 'R.Elbow',
  leftWrist: 'L.Hand', rightWrist: 'R.Hand',
  leftHip: 'L.Hip', rightHip: 'R.Hip',
  leftKnee: 'L.Knee', rightKnee: 'R.Knee',
  leftAnkle: 'L.Ankle', rightAnkle: 'R.Ankle',
};

// Standard skeleton connections
const SKELETON_CONNECTIONS = [
  ['leftShoulder', 'rightShoulder'],
  ['leftShoulder', 'leftElbow'],
  ['leftElbow', 'leftWrist'],
  ['rightShoulder', 'rightElbow'],
  ['rightElbow', 'rightWrist'],
  ['leftShoulder', 'leftHip'],
  ['rightShoulder', 'rightHip'],
  ['leftHip', 'rightHip'],
  ['leftHip', 'leftKnee'],
  ['leftKnee', 'leftAnkle'],
  ['rightHip', 'rightKnee'],
  ['rightKnee', 'rightAnkle'],
];

// Face connections
const FACE_CONNECTIONS = [
  ['nose', 'leftEye'], ['nose', 'rightEye'],
  ['leftEye', 'leftEar'], ['rightEye', 'rightEar'],
];

// ─── Helpers ────────────────────────────────────────────────────
const hsla = (c, a) => `hsla(${c.h}, ${c.s}%, ${c.l}%, ${a})`;

const calcSpeed = (trail) => {
  if (trail.length < 2) return 0;
  const a = trail[trail.length - 2];
  const b = trail[trail.length - 1];
  return Math.hypot(b.x - a.x, b.y - a.y);
};

// ─── Main Skeleton + Trails Draw ────────────────────────────────
export const drawSkeleton = (ctx, keypoints, trails = null, scoreThreshold = 0.3) => {
  if (!keypoints || keypoints.length === 0) return;

  // Build keypoint map by part name
  const kpMap = {};
  keypoints.forEach(kp => {
    if (kp.part) kpMap[kp.part] = getCoords(kp);
  });

  // ──────────────────────────────────────────────────────────────
  // 1. MOTION TRAILS — glowing lines that follow each body part
  // ──────────────────────────────────────────────────────────────
  if (trails) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    Object.entries(trails).forEach(([part, history]) => {
      if (!history || history.length < 2) return;
      const color = PART_COLOR_MAP[part] || COLORS.torso;
      const speed = calcSpeed(history);
      
      // Only show trails if there's meaningful movement (> 2px between frames)
      if (speed < 2) return;

      // Draw the trail with increasing opacity and thickness
      for (let i = 1; i < history.length; i++) {
        const pA = history[i - 1];
        const pB = history[i];
        const ratio = i / history.length; // 0→1 (oldest→newest)

        // Trail line — thicker and more opaque when moving fast
        const baseWidth = 2;
        const speedFactor = Math.min(speed / 15, 1);
        const lineWidth = baseWidth + ratio * (3 + speedFactor * 5);
        const alpha = ratio * (0.3 + speedFactor * 0.5);

        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.strokeStyle = hsla(color, alpha);
        ctx.lineWidth = lineWidth;
        ctx.shadowBlur = ratio * 12;
        ctx.shadowColor = hsla(color, 0.6);
        ctx.stroke();
      }

      // Draw a brighter "head" dot at the newest trail position
      const tip = history[history.length - 1];
      const glowSize = 4 + Math.min(speed / 8, 6);
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, glowSize, 0, Math.PI * 2);
      ctx.fillStyle = hsla(color, 0.7);
      ctx.shadowBlur = 16;
      ctx.shadowColor = hsla(color, 0.9);
      ctx.fill();

      // Draw direction arrow at trail tip if speed is high enough
      if (speed > 5 && history.length >= 2) {
        const prev = history[history.length - 2];
        const angle = Math.atan2(tip.y - prev.y, tip.x - prev.x);
        const arrowLen = 10 + Math.min(speed / 3, 12);
        
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(
          tip.x + Math.cos(angle + 2.6) * arrowLen,
          tip.y + Math.sin(angle + 2.6) * arrowLen
        );
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(
          tip.x + Math.cos(angle - 2.6) * arrowLen,
          tip.y + Math.sin(angle - 2.6) * arrowLen
        );
        ctx.strokeStyle = hsla(color, 0.8);
        ctx.lineWidth = 2.5;
        ctx.shadowBlur = 6;
        ctx.stroke();
      }
    });

    ctx.shadowBlur = 0;
  }

  // ──────────────────────────────────────────────────────────────
  // 2. SKELETON BONES — gradient glow connection lines
  // ──────────────────────────────────────────────────────────────
  ctx.lineCap = 'round';
  
  SKELETON_CONNECTIONS.forEach(([partA, partB]) => {
    const a = kpMap[partA];
    const b = kpMap[partB];
    if (!a || !b || a.score < scoreThreshold || b.score < scoreThreshold) return;

    const colorA = PART_COLOR_MAP[partA] || COLORS.torso;
    const colorB = PART_COLOR_MAP[partB] || COLORS.torso;

    // Create gradient along the bone
    const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    grad.addColorStop(0, hsla(colorA, 0.85));
    grad.addColorStop(1, hsla(colorB, 0.85));

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3.5;
    ctx.shadowBlur = 10;
    ctx.shadowColor = hsla(colorA, 0.5);
    ctx.stroke();
  });

  // Face connections (thinner, subtle)
  FACE_CONNECTIONS.forEach(([partA, partB]) => {
    const a = kpMap[partA];
    const b = kpMap[partB];
    if (!a || !b || a.score < scoreThreshold || b.score < scoreThreshold) return;

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = hsla(COLORS.head, 0.45);
    ctx.lineWidth = 2;
    ctx.shadowBlur = 6;
    ctx.shadowColor = hsla(COLORS.head, 0.4);
    ctx.stroke();
  });

  ctx.shadowBlur = 0;

  // ──────────────────────────────────────────────────────────────
  // 3. JOINT DOTS — color-coded circles at each keypoint
  // ──────────────────────────────────────────────────────────────
  keypoints.forEach(kp => {
    const coords = getCoords(kp);
    if (!coords || coords.score < scoreThreshold) return;

    const color = PART_COLOR_MAP[kp.part] || COLORS.torso;
    const isEndpoint = ['leftWrist', 'rightWrist', 'leftAnkle', 'rightAnkle'].includes(kp.part);
    const radius = isEndpoint ? 7 : 5;

    // Outer glow ring
    ctx.beginPath();
    ctx.arc(coords.x, coords.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = hsla(color, 0.85);
    ctx.shadowBlur = 12;
    ctx.shadowColor = color.hex;
    ctx.fill();

    // Inner bright core
    ctx.beginPath();
    ctx.arc(coords.x, coords.y, 2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.shadowBlur = 0;
    ctx.fill();
  });

  ctx.shadowBlur = 0;

  // ──────────────────────────────────────────────────────────────
  // 4. LABELS — floating info pills with part name + coordinates
  // ──────────────────────────────────────────────────────────────
  const labelOffsets = {
    nose:           { dx: 0,   dy: -35 },
    leftWrist:      { dx: 30,  dy: 10 },
    rightWrist:     { dx: -30, dy: 10 },
    leftShoulder:   { dx: 30,  dy: -15 },
    rightShoulder:  { dx: -30, dy: -15 },
    leftElbow:      { dx: 30,  dy: 0 },
    rightElbow:     { dx: -30, dy: 0 },
    leftHip:        { dx: 25,  dy: 5 },
    rightHip:       { dx: -25, dy: 5 },
    leftKnee:       { dx: 25,  dy: 5 },
    rightKnee:      { dx: -25, dy: 5 },
    leftAnkle:      { dx: 25,  dy: 10 },
    rightAnkle:     { dx: -25, dy: 10 },
  };

  Object.entries(PART_LABELS).forEach(([part, label]) => {
    const kp = kpMap[part];
    if (!kp || kp.score < scoreThreshold) return;

    const color = PART_COLOR_MAP[part] || COLORS.torso;
    const offset = labelOffsets[part] || { dx: 20, dy: -10 };
    
    const labelX = kp.x + offset.dx;
    const labelY = kp.y + offset.dy;

    // Speed info from trails
    let speedText = '';
    if (trails && trails[part] && trails[part].length >= 2) {
      const spd = calcSpeed(trails[part]);
      if (spd > 2) {
        speedText = ` ⟩ ${Math.round(spd)}px/f`;
      }
    }

    // Dashed leader line from joint to label
    ctx.beginPath();
    ctx.moveTo(kp.x, kp.y);
    ctx.lineTo(labelX, labelY);
    ctx.strokeStyle = hsla(color, 0.35);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pill background
    const text = `${label} (${Math.round(kp.x)}, ${Math.round(kp.y)})${speedText}`;
    ctx.font = '600 9px "Outfit", system-ui, sans-serif';
    const textW = ctx.measureText(text).width;
    const padX = 6;
    const pillW = textW + padX * 2;
    const pillH = 16;

    // Position pill to the side indicated by offset direction
    const pillX = offset.dx >= 0 ? labelX + 3 : labelX - pillW - 3;
    const pillY = labelY - pillH / 2;

    ctx.fillStyle = 'rgba(7, 10, 19, 0.88)';
    ctx.strokeStyle = hsla(color, 0.4);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect
      ? ctx.roundRect(pillX, pillY, pillW, pillH, 4)
      : ctx.rect(pillX, pillY, pillW, pillH);
    ctx.fill();
    ctx.stroke();

    // Label text
    ctx.fillStyle = color.hex;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, pillX + padX, pillY + pillH / 2);
  });

  ctx.textBaseline = 'alphabetic';
};


// ─── Face Box Drawing ────────────────────────────────────────────
export const drawFaces = (ctx, faces) => {
  if (!faces || faces.length === 0) return;

  faces.forEach((face) => {
    const [x, y, width, height] = face.box || [0, 0, 0, 0];
    if (width === 0 || height === 0) return;

    // 1. Cyberpunk corner brackets
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.head.hex;
    ctx.shadowBlur = 14;
    ctx.shadowColor = hsla(COLORS.head, 0.6);

    const cl = Math.min(width, height) * 0.2;

    // Top-Left
    ctx.beginPath();
    ctx.moveTo(x + cl, y); ctx.lineTo(x, y); ctx.lineTo(x, y + cl);
    ctx.stroke();
    // Top-Right
    ctx.beginPath();
    ctx.moveTo(x + width - cl, y); ctx.lineTo(x + width, y); ctx.lineTo(x + width, y + cl);
    ctx.stroke();
    // Bottom-Left
    ctx.beginPath();
    ctx.moveTo(x, y + height - cl); ctx.lineTo(x, y + height); ctx.lineTo(x + cl, y + height);
    ctx.stroke();
    // Bottom-Right
    ctx.beginPath();
    ctx.moveTo(x + width - cl, y + height); ctx.lineTo(x + width, y + height); ctx.lineTo(x + width, y + height - cl);
    ctx.stroke();

    // Subtle fill
    ctx.fillStyle = 'rgba(0, 229, 255, 0.03)';
    ctx.shadowBlur = 0;
    ctx.fillRect(x, y, width, height);

    // 2. Info label above face
    const labels = [];
    if (face.age !== undefined) labels.push(`Age: ~${Math.round(face.age)}`);
    if (face.gender) labels.push(`${face.gender.toUpperCase()} ${Math.round((face.genderScore || 1) * 100)}%`);
    if (face.emotion && face.emotion.length > 0) {
      const top = face.emotion.reduce((a, b) => a.score > b.score ? a : b);
      if (top.score > 0.3) labels.push(top.emotion.charAt(0).toUpperCase() + top.emotion.slice(1));
    }

    if (labels.length > 0) {
      const fullLabel = labels.join(' │ ');
      ctx.font = 'bold 11px "Outfit", system-ui, sans-serif';
      const tw = ctx.measureText(fullLabel).width;
      const px = 8;
      const pw = tw + px * 2;
      const ph = 22;
      const pX = x + (width - pw) / 2;
      const pY = y - 10 - ph;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = hsla(COLORS.head, 0.45);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(pX, pY, pw, ph, 6) : ctx.rect(pX, pY, pw, ph);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fullLabel, x + width / 2, pY + ph / 2);
      ctx.textBaseline = 'alphabetic';
    }
  });

  ctx.shadowBlur = 0;
};
