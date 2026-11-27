import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

export type FaceGateStatus =
  | 'NO_FACE'
  | 'MULTIPLE_FACES'
  | 'POOR_LIGHTING'
  | 'POSE_OUT_OF_RANGE'
  | 'EYES_CLOSED'
  | 'READY';

export type LivenessPhase = 'AWAITING_ACTION' | 'ACTION_DETECTED' | 'PASSED';

export interface FaceAnalysisResult {
  engineMode: 'mediapipe' | 'canvas-fallback';
  faceCount: number;
  status: FaceGateStatus;
  guidance: string;
  isReadyToCapture: boolean;
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  leftEyeOpenProb: number;
  rightEyeOpenProb: number;
  meanLuma: number;
  boundingBox: { left: number; top: number; width: number; height: number } | null;
  embedding128: number[] | null;
}

export interface LivenessState {
  phase: LivenessPhase;
  instruction: string;
}

export class BlinkLivenessTracker {
  private sawBlink = false;

  reset(): LivenessState {
    this.sawBlink = false;
    return { phase: 'AWAITING_ACTION', instruction: 'Blink both eyes naturally to verify' };
  }

  evaluate(leftEyeOpen: number, rightEyeOpen: number): LivenessState {
    if (!this.sawBlink) {
      if (leftEyeOpen < 0.48 && rightEyeOpen < 0.48) {
        this.sawBlink = true;
        return { phase: 'ACTION_DETECTED', instruction: 'Blink detected — open eyes & hold steady' };
      }
      return { phase: 'AWAITING_ACTION', instruction: 'Blink both eyes naturally to verify' };
    }
    if (leftEyeOpen >= 0.62 && rightEyeOpen >= 0.62) {
      return { phase: 'PASSED', instruction: 'Liveness verified' };
    }
    return { phase: 'ACTION_DETECTED', instruction: 'Open both eyes & hold steady' };
  }
}

export function l2Normalize(vec: number[]): number[] {
  let sumSq = 0;
  for (const v of vec) sumSq += v * v;
  const norm = Math.sqrt(sumSq) || 1;
  return vec.map((v) => v / norm);
}

export function averageAndNormalizeEmbeddings(vectors: number[][]): number[] {
  if (vectors.length === 0) return [];
  const dim = vectors[0].length;
  const avg = new Array<number>(dim).fill(0);
  for (const vec of vectors) {
    for (let i = 0; i < dim; i++) avg[i] += vec[i] / vectors.length;
  }
  return l2Normalize(avg);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom < 1e-12 ? 0 : dot / denom;
}

const KEY_LANDMARK_INDICES = [
  1, 4, 6, 10, 33, 61, 70, 105, 133, 145, 152, 159, 172, 199, 234, 263,
  291, 300, 334, 362, 374, 386, 397, 454,
];

let landmarkerPromise: Promise<FaceLandmarker | null> | null = null;

export async function getFaceLandmarker(): Promise<FaceLandmarker | null> {
  if (landmarkerPromise) return landmarkerPromise;
  landmarkerPromise = (async () => {
    try {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe-wasm');
      return await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'IMAGE',
        numFaces: 2,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      });
    } catch {
      return null;
    }
  })();
  return landmarkerPromise;
}

function computeMeanLumaFromImageData(data: Uint8ClampedArray): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 16) {
    sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    count++;
  }
  return count === 0 ? 128 : sum / count;
}

function extractPatchDescriptor64(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number
): number[] {
  const off = document.createElement('canvas');
  off.width = 112;
  off.height = 112;
  const octx = off.getContext('2d');
  if (!octx) return new Array<number>(64).fill(0);

  octx.drawImage(ctx.canvas, left, top, width, height, 0, 0, 112, 112);
  const imgData = octx.getImageData(0, 0, 112, 112).data;

  // 8x8 spatial luminance grid over normalized [-1, 1] pixel values
  const grid = new Array<number>(64).fill(0);
  const cellW = 14;
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      let sum = 0;
      for (let py = 0; py < cellW; py++) {
        for (let px = 0; px < cellW; px++) {
          const x = gx * cellW + px;
          const y = gy * cellW + py;
          const idx = (y * 112 + x) * 4;
          const gray = (0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2] - 127.5) / 127.5;
          sum += gray;
        }
      }
      grid[gy * 8 + gx] = sum / (cellW * cellW);
    }
  }
  const mean = grid.reduce((a, b) => a + b, 0) / 64;
  return l2Normalize(grid.map((v) => v - mean));
}

export async function analyzeVideoOrImageFrame(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  workCanvas: HTMLCanvasElement
): Promise<FaceAnalysisResult> {
  const srcWidth =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
      ? source.naturalWidth
      : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
      ? source.naturalHeight
      : source.height;

  if (!srcWidth || !srcHeight) {
    return {
      engineMode: 'canvas-fallback',
      faceCount: 0,
      status: 'NO_FACE',
      guidance: 'Waiting for camera frames…',
      isReadyToCapture: false,
      yawDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      leftEyeOpenProb: 0,
      rightEyeOpenProb: 0,
      meanLuma: 128,
      boundingBox: null,
      embedding128: null,
    };
  }

  workCanvas.width = 480;
  workCanvas.height = Math.round((srcHeight / srcWidth) * 480);
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }
  ctx.drawImage(source, 0, 0, workCanvas.width, workCanvas.height);

  const frameData = ctx.getImageData(0, 0, workCanvas.width, workCanvas.height).data;
  const meanLuma = computeMeanLumaFromImageData(frameData);

  const landmarker = await getFaceLandmarker();
  if (!landmarker) {
    // Fallback deterministic 128-D normalized descriptor from centered crop if WASM CDN blocked
    const cropSize = Math.min(workCanvas.width, workCanvas.height) * 0.56;
    const left = Math.round((workCanvas.width - cropSize) / 2);
    const top = Math.round((workCanvas.height - cropSize) / 2);
    const patch64 = extractPatchDescriptor64(ctx, left, top, cropSize, cropSize);
    const emb128 = l2Normalize([...patch64, ...patch64.map((v, i) => (i % 2 === 0 ? v : -v * 0.5))]);
    const lightingOk = meanLuma >= 45 && meanLuma <= 230;
    return {
      engineMode: 'canvas-fallback',
      faceCount: 1,
      status: lightingOk ? 'READY' : 'POOR_LIGHTING',
      guidance: lightingOk ? 'Center face inside oval · Ready' : 'Adjust room lighting',
      isReadyToCapture: lightingOk,
      yawDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      leftEyeOpenProb: 0.92,
      rightEyeOpenProb: 0.92,
      meanLuma,
      boundingBox: { left, top, width: cropSize, height: cropSize },
      embedding128: emb128,
    };
  }

  const detection = landmarker.detect(workCanvas);
  const faceCount = detection.faceLandmarks.length;

  if (faceCount === 0) {
    return {
      engineMode: 'mediapipe',
      faceCount: 0,
      status: 'NO_FACE',
      guidance: 'No face detected. Position your face inside the oval.',
      isReadyToCapture: false,
      yawDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      leftEyeOpenProb: 0,
      rightEyeOpenProb: 0,
      meanLuma,
      boundingBox: null,
      embedding128: null,
    };
  }

  if (faceCount > 1) {
    return {
      engineMode: 'mediapipe',
      faceCount,
      status: 'MULTIPLE_FACES',
      guidance: 'Multiple faces detected. Ensure only you are in frame.',
      isReadyToCapture: false,
      yawDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      leftEyeOpenProb: 0,
      rightEyeOpenProb: 0,
      meanLuma,
      boundingBox: null,
      embedding128: null,
    };
  }

  const landmarks = detection.faceLandmarks[0];
  const blendshapes = detection.faceBlendshapes?.[0]?.categories ?? [];
  const blinkLeft = blendshapes.find((c) => c.categoryName === 'eyeBlinkLeft')?.score ?? 0.05;
  const blinkRight = blendshapes.find((c) => c.categoryName === 'eyeBlinkRight')?.score ?? 0.05;
  const leftEyeOpenProb = Math.max(0, Math.min(1, 1 - blinkLeft));
  const rightEyeOpenProb = Math.max(0, Math.min(1, 1 - blinkRight));

  // Estimate Yaw, Pitch, Roll from transformation matrix or facial anchors
  let yawDeg = 0;
  let pitchDeg = 0;
  let rollDeg = 0;
  const matrixData = detection.facialTransformationMatrixes?.[0]?.data;
  if (matrixData && matrixData.length >= 12) {
    const r00 = matrixData[0];
    const r10 = matrixData[4];
    const r20 = matrixData[8];
    const r21 = matrixData[9];
    const r22 = matrixData[10];
    pitchDeg = (Math.atan2(-r21, r22) * 180) / Math.PI;
    yawDeg = (Math.asin(Math.max(-1, Math.min(1, r20))) * 180) / Math.PI;
    rollDeg = (Math.atan2(r10, r00) * 180) / Math.PI;
  } else {
    const leftEye = landmarks[33];
    const rightEye = landmarks[263];
    const nose = landmarks[1];
    const eyeMidX = (leftEye.x + rightEye.x) / 2;
    yawDeg = (nose.x - eyeMidX) * 180;
    rollDeg = (Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * 180) / Math.PI;
  }

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (const pt of landmarks) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const boxW = (maxX - minX) * workCanvas.width;
  const boxH = (maxY - minY) * workCanvas.height;
  const padX = boxW * 0.08;
  const padY = boxH * 0.08;
  const safeLeft = Math.max(0, Math.floor(minX * workCanvas.width - padX));
  const safeTop = Math.max(0, Math.floor(minY * workCanvas.height - padY));
  const safeRight = Math.min(workCanvas.width, Math.ceil(maxX * workCanvas.width + padX));
  const safeBottom = Math.min(workCanvas.height, Math.ceil(maxY * workCanvas.height + padY));
  const safeWidth = Math.max(1, safeRight - safeLeft);
  const safeHeight = Math.max(1, safeBottom - safeTop);

  // Build 64-D translation & scale-normalized 3D landmark descriptor
  const noseTip = landmarks[1];
  const leftEyeOuter = landmarks[33];
  const rightEyeOuter = landmarks[263];
  const interOcular =
    Math.hypot(
      rightEyeOuter.x - leftEyeOuter.x,
      rightEyeOuter.y - leftEyeOuter.y,
      (rightEyeOuter.z ?? 0) - (leftEyeOuter.z ?? 0)
    ) || 0.1;

  const geom64: number[] = [];
  for (const idx of KEY_LANDMARK_INDICES) {
    const pt = landmarks[idx];
    geom64.push((pt.x - noseTip.x) / interOcular);
    geom64.push((pt.y - noseTip.y) / interOcular);
    if (geom64.length < 64) {
      geom64.push(((pt.z ?? 0) - (noseTip.z ?? 0)) / interOcular);
    }
  }
  while (geom64.length < 64) geom64.push(0);
  const normGeom64 = l2Normalize(geom64.slice(0, 64));
  const patch64 = extractPatchDescriptor64(ctx, safeLeft, safeTop, safeWidth, safeHeight);
  // Weight geometry higher (0.8) than lighting-sensitive texture patch (0.2)
  const embedding128 = l2Normalize([
    ...normGeom64.map((v) => v * 0.8),
    ...patch64.map((v) => v * 0.2),
  ]);

  let status: FaceGateStatus = 'READY';
  let guidance = 'Hold steady · Ready';
  if (meanLuma < 45 || meanLuma > 230) {
    status = 'POOR_LIGHTING';
    guidance = 'Adjust lighting so your face is evenly lit.';
  } else if (Math.abs(yawDeg) > 16 || Math.abs(pitchDeg) > 16 || Math.abs(rollDeg) > 14) {
    status = 'POSE_OUT_OF_RANGE';
    guidance = 'Look straight ahead with a level head pose.';
  } else if (leftEyeOpenProb < 0.55 || rightEyeOpenProb < 0.55) {
    status = 'EYES_CLOSED';
    guidance = 'Keep both eyes open.';
  }

  return {
    engineMode: 'mediapipe',
    faceCount: 1,
    status,
    guidance,
    isReadyToCapture: status === 'READY',
    yawDeg,
    pitchDeg,
    rollDeg,
    leftEyeOpenProb,
    rightEyeOpenProb,
    meanLuma,
    boundingBox: { left: safeLeft, top: safeTop, width: safeWidth, height: safeHeight },
    embedding128,
  };
}
