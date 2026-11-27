import { useMemo, useState } from 'react';
import { Camera, Check, CheckCircle2, Copy, Loader2, ShieldCheck } from 'lucide-react';
import { STEP3_ANDROID_FILES } from '../data/step3Data';

type GateStatus =
  | 'NO_FACE'
  | 'MULTIPLE_FACES'
  | 'POOR_LIGHTING'
  | 'POSE_OUT_OF_RANGE'
  | 'EYES_CLOSED'
  | 'READY';

export function Step3FaceEnrollmentView() {
  const [faceCount, setFaceCount] = useState<number>(1);
  const [yawY, setYawY] = useState<number>(2);
  const [pitchX, setPitchX] = useState<number>(-1);
  const [rollZ, setRollZ] = useState<number>(1);
  const [eyeOpenProb, setEyeOpenProb] = useState<number>(0.94);
  const [meanLuma, setMeanLuma] = useState<number>(138);

  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [enrolledTemplate, setEnrolledTemplate] = useState<{
    uid: string;
    isFaceEnrolled: boolean;
    embeddingPreview: string;
    encryptedBase64: string;
    ivBase64: string;
    keyWrapId: string;
  } | null>(null);

  const [selectedFileId, setSelectedFileId] = useState<string>(STEP3_ANDROID_FILES[0].id);
  const [copiedFile, setCopiedFile] = useState<boolean>(false);

  const qualityEval = useMemo(() => {
    let status: GateStatus = 'READY';
    let guidance = 'Face aligned. Hold steady to capture template.';

    if (faceCount === 0) {
      status = 'NO_FACE';
      guidance = 'No face detected. Position your face inside the guide.';
    } else if (faceCount > 1) {
      status = 'MULTIPLE_FACES';
      guidance = 'Multiple faces detected. Ensure only you are in frame.';
    } else if (meanLuma < 55) {
      status = 'POOR_LIGHTING';
      guidance = 'Scene is too dark. Move to brighter, even lighting.';
    } else if (meanLuma > 220) {
      status = 'POOR_LIGHTING';
      guidance = 'Overexposed glare detected. Reduce direct backlight.';
    } else if (Math.abs(yawY) > 12 || Math.abs(pitchX) > 12 || Math.abs(rollZ) > 10) {
      status = 'POSE_OUT_OF_RANGE';
      guidance = 'Look straight ahead with a neutral, level head pose.';
    } else if (eyeOpenProb < 0.7) {
      status = 'EYES_CLOSED';
      guidance = 'Keep both eyes clearly open and look at the camera.';
    }

    return { status, guidance, isReady: status === 'READY' };
  }, [faceCount, meanLuma, yawY, pitchX, rollZ, eyeOpenProb]);

  const guideStroke =
    qualityEval.status === 'READY'
      ? '#16A34A'
      : qualityEval.status === 'NO_FACE' || qualityEval.status === 'MULTIPLE_FACES'
        ? '#DC2626'
        : '#F59E0B';

  const handleCaptureAndEnroll = () => {
    if (!qualityEval.isReady) return;
    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      setEnrolledTemplate({
        uid: 'usr_9f82a1c4e7',
        isFaceEnrolled: true,
        embeddingPreview: '[0.0841, -0.1429, 0.0512, 0.1194, ... 192 floats, L2 norm = 1.0000]',
        encryptedBase64: 'Q7mK9pL2vR8xW1nZ0cB4hJ6yT3fM... (AES-256-GCM)',
        ivBase64: 'rT4vN9mP2xK8qL1z',
        keyWrapId: 'facevote_biometric_aes_key_v1',
      });
    }, 650);
  };

  const selectedFile =
    STEP3_ANDROID_FILES.find((f) => f.id === selectedFileId) ?? STEP3_ANDROID_FILES[0];

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.code);
      setCopiedFile(true);
      setTimeout(() => setCopiedFile(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">
          Step 3 · CameraX + ML Kit Face Enrollment &amp; Encrypted Template Persistence
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          Face Enrollment Quality Gates &amp; Embedding Pipeline
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Adjust the simulated front-camera conditions below to test ML Kit quality gates
          (single-face enforcement, head Euler pose bounds, eye-open probability, and Y-plane
          lighting), then capture to extract a 192-D L2-normalized MobileFaceNet vector, encrypt
          it with AES-256-GCM, and commit <code className="font-mono text-xs">isFaceEnrolled = true</code>.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Simulated CameraX + Compose Phone Preview & Controls */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Simulated CameraX &amp; ML Kit Feed
              </h2>
              <button
                type="button"
                onClick={() => {
                  setFaceCount(1);
                  setYawY(2);
                  setPitchX(-1);
                  setRollZ(1);
                  setEyeOpenProb(0.94);
                  setMeanLuma(138);
                  setEnrolledTemplate(null);
                }}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                Reset Ideal Frame
              </button>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700">Detected Faces</span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-md bg-slate-100 p-1">
                {[0, 1, 2].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setFaceCount(count)}
                    className={`rounded py-1 font-mono text-xs font-medium transition-colors ${
                      faceCount === count
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {count} {count === 1 ? 'Face' : 'Faces'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="flex justify-between text-slate-700">
                  <span>Yaw (Euler Y)</span>
                  <span className="font-mono tabular-nums">{yawY}°</span>
                </div>
                <input
                  type="range"
                  min={-25}
                  max={25}
                  value={yawY}
                  onChange={(e) => setYawY(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-700"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-700">
                  <span>Pitch (Euler X)</span>
                  <span className="font-mono tabular-nums">{pitchX}°</span>
                </div>
                <input
                  type="range"
                  min={-25}
                  max={25}
                  value={pitchX}
                  onChange={(e) => setPitchX(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-700"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-700">
                  <span>Eyes Open Prob</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(eyeOpenProb * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.99}
                  step={0.01}
                  value={eyeOpenProb}
                  onChange={(e) => setEyeOpenProb(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-700"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-700">
                  <span>Scene Luma</span>
                  <span className="font-mono tabular-nums">{meanLuma}</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={245}
                  value={meanLuma}
                  onChange={(e) => setMeanLuma(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-700"
                />
              </div>
            </div>
          </div>

          {/* Android FaceEnrollmentScreen Viewport */}
          <div className="mx-auto max-w-[340px] overflow-hidden rounded-2xl border-4 border-slate-900 bg-slate-950 shadow-sm">
            <div className="relative flex h-64 flex-col items-center justify-center bg-slate-900 px-4">
              <div className="absolute top-3 left-3 right-3 rounded-md bg-black/70 px-3 py-2 text-center text-[11px] leading-snug text-white">
                {qualityEval.guidance}
              </div>

              {/* Oval Face Alignment Guide */}
              <div
                className="mt-6 flex h-36 w-28 items-center justify-center rounded-full border-2 transition-colors"
                style={{
                  borderColor: guideStroke,
                  transform: `translateX(${yawY * 0.7}px) translateY(${-pitchX * 0.5}px) rotate(${rollZ}deg)`,
                }}
              >
                {faceCount === 0 ? (
                  <span className="font-mono text-[10px] text-slate-400">NO FACE</span>
                ) : faceCount > 1 ? (
                  <span className="font-mono text-[10px] text-red-400">2 FACES</span>
                ) : (
                  <Camera className="h-7 w-7 text-slate-300" />
                )}
              </div>
            </div>

            <div className="bg-white p-4 space-y-3">
              <div className="flex items-center justify-between font-mono text-[11px] text-slate-600 tabular-nums">
                <span>Faces: {faceCount}</span>
                <span>
                  Yaw {yawY}° · Pitch {pitchX}°
                </span>
                <span>Eyes {Math.round(eyeOpenProb * 100)}%</span>
              </div>

              <button
                type="button"
                disabled={!qualityEval.isReady || isProcessing}
                onClick={handleCaptureAndEnroll}
                className="flex h-10 w-full items-center justify-center rounded-full bg-[#1D4ED8] text-xs font-medium text-white hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors"
              >
                {isProcessing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  'Capture & Enroll Face'
                )}
              </button>
            </div>
          </div>

          {enrolledTemplate && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                <span>Firestore Batch Committed (RAM Bitmap Recycled)</span>
              </div>
              <div className="font-mono text-[11px] text-emerald-950 space-y-1">
                <p>users/{enrolledTemplate.uid}.isFaceEnrolled = true</p>
                <p>Vector: {enrolledTemplate.embeddingPreview}</p>
                <p>
                  face_templates/{enrolledTemplate.uid}.encryptedEmbedding ={' '}
                  {enrolledTemplate.encryptedBase64}
                </p>
                <p>Key Alias: {enrolledTemplate.keyWrapId}</p>
              </div>
            </div>
          )}
        </div>

        {/* Right: Step 3 Kotlin Source Files */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-xs font-semibold text-slate-700">
                Step 3 Kotlin Implementation Files ({STEP3_ANDROID_FILES.length} modules)
              </p>
              <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
                <ShieldCheck className="h-3.5 w-3.5" />
                RAM-only frame processing
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {STEP3_ANDROID_FILES.map((file) => {
                const active = file.id === selectedFile.id;
                const shortName = file.path.split('/').pop();
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setSelectedFileId(file.id)}
                    className={`rounded-md px-2.5 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {shortName}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="font-mono text-xs font-medium text-blue-700">{selectedFile.path}</p>
              <p className="mt-1 text-xs text-slate-600">{selectedFile.summary}</p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-950 text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
              <p className="font-mono text-xs text-slate-300">{selectedFile.path}</p>
              <button
                type="button"
                onClick={handleCopyFile}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {copiedFile ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Copied File</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy File</span>
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-[500px] overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-200">
              {selectedFile.code}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
