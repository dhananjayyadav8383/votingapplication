import { DragEvent, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Eye,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Upload,
  UserCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  analyzeVideoOrImageFrame,
  averageAndNormalizeEmbeddings,
  BlinkLivenessTracker,
  FaceAnalysisResult,
  LivenessState,
} from '../../lib/faceBiometrics';

interface LiveCameraScannerProps {
  mode: 'enroll' | 'verify';
  isDebugHudEnabled: boolean;
  similarityThreshold: number;
  lastSimilarityScore: number | null;
  onThresholdChange: (next: number) => void;
  onToggleDebugHud: (next: boolean) => void;
  onEnrollmentComplete: (averagedEmbedding128: number[]) => Promise<void>;
  onVerificationSample: (embedding128: number[]) => Promise<boolean>;
  onCancel: () => void;
}

export function LiveCameraScanner({
  mode,
  isDebugHudEnabled,
  similarityThreshold,
  lastSimilarityScore,
  onThresholdChange,
  onToggleDebugHud,
  onEnrollmentComplete,
  onVerificationSample,
  onCancel,
}: LiveCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const livenessRef = useRef<BlinkLivenessTracker>(new BlinkLivenessTracker());
  const enrollBufferRef = useRef<number[][]>([]);
  const busyRef = useRef<boolean>(false);
  const completedRef = useRef<boolean>(false);
  const lastSampleAtRef = useRef<number>(0);

  const [cameraAttempt, setCameraAttempt] = useState<number>(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<FaceAnalysisResult | null>(null);
  const [liveness, setLiveness] = useState<LivenessState>(() => livenessRef.current.reset());
  const [framesCollected, setFramesCollected] = useState<number>(0);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [photoModeActive, setPhotoModeActive] = useState<boolean>(false);
  const [dragOver, setDragOver] = useState<boolean>(false);

  useEffect(() => {
    workCanvasRef.current = document.createElement('canvas');
    let cancelled = false;
    setCameraError(null);
    setCameraReady(false);

    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera API unavailable in this browser context.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? err.message
              : 'Camera permission denied or no webcam found.'
          );
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraAttempt]);

  useEffect(() => {
    if (!cameraReady || photoModeActive) return;
    let active = true;
    let timerId: number | null = null;

    const tick = async () => {
      if (!active) return;
      const video = videoRef.current;
      const canvas = workCanvasRef.current;
      if (video && canvas && video.readyState >= 2 && !completedRef.current) {
        try {
          const result = await analyzeVideoOrImageFrame(video, canvas);
          if (!active) return;
          setAnalysis(result);

          if (mode === 'verify' && result.faceCount === 1) {
            const nextLiveness = livenessRef.current.evaluate(
              result.leftEyeOpenProb,
              result.rightEyeOpenProb
            );
            setLiveness(nextLiveness);
          }

          const now = performance.now();
          const minInterval = mode === 'enroll' ? 280 : 350;
          if (
            result.isReadyToCapture &&
            result.embedding128 &&
            !busyRef.current &&
            now - lastSampleAtRef.current >= minInterval
          ) {
            if (mode === 'enroll') {
              lastSampleAtRef.current = now;
              enrollBufferRef.current.push(result.embedding128);
              const count = enrollBufferRef.current.length;
              setFramesCollected(count);
              if (count >= 3) {
                completedRef.current = true;
                busyRef.current = true;
                setSubmitting(true);
                const master = averageAndNormalizeEmbeddings(enrollBufferRef.current);
                enrollBufferRef.current = [];
                try {
                  await onEnrollmentComplete(master);
                } catch {
                  completedRef.current = false;
                  setFramesCollected(0);
                } finally {
                  busyRef.current = false;
                  setSubmitting(false);
                }
              }
            } else {
              const currentLiveness = livenessRef.current.evaluate(
                result.leftEyeOpenProb,
                result.rightEyeOpenProb
              );
              if (currentLiveness.phase === 'PASSED') {
                lastSampleAtRef.current = now;
                busyRef.current = true;
                setSubmitting(true);
                try {
                  const matched = await onVerificationSample(result.embedding128);
                  if (matched) {
                    completedRef.current = true;
                  } else {
                    livenessRef.current.reset();
                    setLiveness(livenessRef.current.reset());
                  }
                } finally {
                  busyRef.current = false;
                  setSubmitting(false);
                }
              }
            }
          }
        } catch {
          // continue loop cleanly
        }
      }
      if (active) {
        timerId = window.setTimeout(tick, 120);
      }
    };

    timerId = window.setTimeout(tick, 120);
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [cameraReady, photoModeActive, mode, onEnrollmentComplete, onVerificationSample]);

  const handlePhotoUpload = async (file: File | null) => {
    if (!file || !workCanvasRef.current) return;
    setPhotoModeActive(true);
    setSubmitting(true);
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not decode image file.'));
        img.src = url;
      });
      const result = await analyzeVideoOrImageFrame(img, workCanvasRef.current);
      URL.revokeObjectURL(url);
      setAnalysis(result);
      if (!result.embedding128) {
        setCameraError(result.guidance);
        return;
      }
      setCameraError(null);
      if (mode === 'enroll') {
        setFramesCollected(3);
        await onEnrollmentComplete(result.embedding128);
      } else {
        setLiveness({ phase: 'PASSED', instruction: 'Portrait frame verified' });
        await onVerificationSample(result.embedding128);
      }
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Failed to process uploaded photo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    if (file && file.type.startsWith('image/')) {
      handlePhotoUpload(file);
    }
  };

  const isSuccessState =
    submitting ||
    (mode === 'enroll' && framesCollected === 3) ||
    (lastSimilarityScore !== null && lastSimilarityScore >= similarityThreshold);

  const visualColor = isSuccessState
    ? '#10B981'
    : analysis?.status === 'NO_FACE' || analysis?.status === 'MULTIPLE_FACES'
    ? '#EF4444'
    : analysis?.status === 'READY'
    ? '#2563EB'
    : '#F59E0B';

  const statusText = submitting
    ? mode === 'enroll'
      ? 'Encrypting 3-frame AES-256-GCM template…'
      : 'Comparing live embedding…'
    : mode === 'enroll'
    ? framesCollected > 0
      ? `Sampling frame ${framesCollected}/3 · Hold steady`
      : analysis?.guidance ?? 'Center face inside the guide'
    : liveness.phase === 'PASSED'
    ? 'Liveness passed · Matching face'
    : analysis?.status === 'READY' || analysis?.status === 'EYES_CLOSED'
    ? liveness.instruction
    : analysis?.guidance ?? 'Position face inside guide';

  const singleFaceOk = (analysis?.faceCount ?? 0) === 1;
  const lightingPoseOk =
    singleFaceOk &&
    analysis?.status !== 'POOR_LIGHTING' &&
    analysis?.status !== 'POSE_OUT_OF_RANGE';
  const blinkOk = liveness.phase === 'PASSED';
  const thresholdMarkerPct = Math.round(((similarityThreshold - 0.5) / 0.5) * 100);
  const scoreMarkerPct =
    lastSimilarityScore !== null
      ? Math.max(0, Math.min(100, Math.round(((lastSimilarityScore - 0.5) / 0.5) * 100)))
      : 0;

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`relative overflow-hidden rounded-lg bg-slate-950 aspect-[4/3] max-h-[420px] w-full flex items-center justify-center border transition-colors ${
          dragOver ? 'border-blue-400 ring-2 ring-blue-500/40' : 'border-slate-800'
        }`}
      >
        {!cameraError ? (
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover -scale-x-100"
          />
        ) : (
          <div className="p-6 text-center text-slate-200 max-w-md space-y-3">
            <Camera className="mx-auto h-8 w-8 text-slate-400" />
            <p className="text-sm font-semibold text-white">Camera Unavailable or Blocked</p>
            <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Drop a portrait image here, upload below, or retry camera permission to run the 112×112 embedding pipeline.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPhotoModeActive(false);
                  setCameraAttempt((c) => c + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry Camera</span>
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0">
                <Upload className="h-3.5 w-3.5" />
                <span>Select Portrait Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handlePhotoUpload(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
          </div>
        )}

        {/* Civic-Tech Oval Cutout Overlay + Animated Corner Brackets */}
        {!cameraError && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <div className="relative flex items-center justify-center">
              <motion.div
                animate={{
                  scale: analysis?.status === 'READY' ? 1.02 : 1,
                }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="relative h-56 w-44 rounded-[50%] border-2 overflow-hidden transition-colors duration-200"
                style={{
                  borderColor: visualColor,
                  boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.56)',
                }}
              >
                {/* Animated compositor-only scan sweep while scanning */}
                {!completedRef.current && (
                  <motion.div
                    initial={{ y: -24, opacity: 0.2 }}
                    animate={{ y: 224, opacity: [0.15, 0.55, 0.15] }}
                    transition={{
                      duration: 2.2,
                      repeat: Infinity,
                      ease: 'linear',
                    }}
                    className="h-8 w-full"
                    style={{
                      background: `linear-gradient(to bottom, transparent, ${visualColor}44, transparent)`,
                    }}
                  />
                )}
              </motion.div>

              {/* Corner Targeting Reticle */}
              <svg
                className="absolute -inset-4 h-[calc(100%+2rem)] w-[calc(100%+2rem)] transition-colors duration-200"
                viewBox="0 0 210 260"
                fill="none"
                aria-hidden="true"
              >
                <path d="M8 30 V8 H30" stroke={visualColor} strokeWidth="2.5" strokeLinecap="square" />
                <path d="M180 8 H202 V30" stroke={visualColor} strokeWidth="2.5" strokeLinecap="square" />
                <path d="M8 230 V252 H30" stroke={visualColor} strokeWidth="2.5" strokeLinecap="square" />
                <path d="M180 252 H202 V230" stroke={visualColor} strokeWidth="2.5" strokeLinecap="square" />
              </svg>
            </div>

            <div
              className="mt-5 rounded-md px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition-colors duration-200"
              style={{ backgroundColor: visualColor }}
            >
              {statusText}
            </div>
          </div>
        )}

        {/* Top-left Engine Readout */}
        <div className="absolute left-3 top-3 rounded-md bg-slate-900/85 border border-slate-700/80 px-2.5 py-1 text-[11px] font-mono text-slate-200">
          {analysis?.engineMode === 'mediapipe'
            ? 'MediaPipe 468-Landmark'
            : analysis?.engineMode === 'canvas-fallback'
            ? '112×112 Patch Descriptor'
            : 'Initializing Vision…'}
        </div>

        {/* Top-right Debug HUD Toggle */}
        {mode === 'verify' && (
          <button
            type="button"
            onClick={() => onToggleDebugHud(!isDebugHudEnabled)}
            className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900/85 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{isDebugHudEnabled ? 'Hide HUD' : 'Debug HUD'}</span>
          </button>
        )}

        {/* Biometric Debug HUD */}
        {mode === 'verify' && isDebugHudEnabled && (
          <div className="absolute left-3 right-3 bottom-3 rounded-md bg-slate-950/92 p-3 text-xs text-slate-100 space-y-2 border border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
              <span>
                Cosine:{' '}
                <strong
                  className={
                    lastSimilarityScore !== null && lastSimilarityScore >= similarityThreshold
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }
                >
                  {lastSimilarityScore !== null
                    ? `${lastSimilarityScore.toFixed(3)} (${(lastSimilarityScore * 100).toFixed(1)}%)`
                    : 'Awaiting blink'}
                </strong>
              </span>
              <span className="text-blue-300">Threshold: {similarityThreshold.toFixed(2)}</span>
            </div>

            {/* Visual Threshold vs Live Score Bar */}
            <div className="relative h-2 w-full rounded bg-slate-800 overflow-hidden">
              {lastSimilarityScore !== null && (
                <div
                  className={`h-full transition-all duration-200 ${
                    lastSimilarityScore >= similarityThreshold ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                  style={{ width: `${scoreMarkerPct}%` }}
                />
              )}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white"
                style={{ left: `${thresholdMarkerPct}%` }}
                title={`Threshold ${similarityThreshold.toFixed(2)}`}
              />
            </div>

            <input
              type="range"
              min={0.7}
              max={0.95}
              step={0.01}
              value={similarityThreshold}
              onChange={(e) => onThresholdChange(parseFloat(e.target.value))}
              className="w-full accent-blue-500"
              aria-label="Live similarity threshold slider"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-300 tabular-nums">
              <span>
                Yaw {Math.round(analysis?.yawDeg ?? 0)}° · Pitch {Math.round(analysis?.pitchDeg ?? 0)}° · Roll{' '}
                {Math.round(analysis?.rollDeg ?? 0)}°
              </span>
              <span>
                Eyes L {Math.round((analysis?.leftEyeOpenProb ?? 0) * 100)}% · R{' '}
                {Math.round((analysis?.rightEyeOpenProb ?? 0) * 100)}% · Luma{' '}
                {Math.round(analysis?.meanLuma ?? 0)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Live Multi-Step Biometric Gate Checklist */}
      {mode === 'enroll' ? (
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((slot) => {
            const filled = framesCollected >= slot;
            return (
              <div
                key={slot}
                className={`rounded-md border px-3 py-2 text-xs transition-colors ${
                  filled
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <div className="flex items-center justify-between font-mono font-medium">
                  <span>Frame 0{slot}</span>
                  {filled && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                </div>
                <div className="mt-1.5 h-1 w-full rounded bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      filled ? 'w-full bg-emerald-600' : 'w-0 bg-blue-600'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-3">
          <div
            className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
              singleFaceOk
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5 shrink-0" />
            <span>1. Single Face ({analysis?.faceCount ?? 0})</span>
          </div>
          <div
            className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
              lightingPoseOk
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            <Sun className="h-3.5 w-3.5 shrink-0" />
            <span>2. Lighting &amp; Pose</span>
          </div>
          <div
            className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
              blinkOk
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            {blinkOk ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Eye className="h-3.5 w-3.5 shrink-0" />}
            <span>3. Blink Liveness</span>
          </div>
        </div>
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-slate-600">
          <ShieldAlert className="h-3.5 w-3.5 text-slate-500 shrink-0" />
          <span>No raw photo is uploaded; only L2-normalized 128-D vectors leave your browser.</span>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0">
            <Upload className="h-3.5 w-3.5" />
            <span>Use Portrait Photo</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handlePhotoUpload(e.target.files?.[0] ?? null)}
            />
          </label>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
