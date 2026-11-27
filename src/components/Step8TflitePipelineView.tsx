import { useMemo, useState } from 'react';
import { Check, Copy, Cpu, Play, RotateCcw } from 'lucide-react';
import { STEP8_ANDROID_FILES } from '../data/step8Data';

type PipelineModeUi = 'ENROLLMENT_MASTER_3_FRAMES' | 'VERIFICATION_THROTTLED';
type RotationDeg = 0 | 90 | 270;
type EmbeddingDim = 192 | 128;

interface FrameEvent {
  frameIndex: number;
  timestampMs: number;
  outcome: 'TFLITE_DISPATCHED' | 'THROTTLED_CLOSED' | 'AWAITING_LIVENESS';
  note: string;
}

const SAMPLE_VECTORS: Record<number, number[]> = {
  1: [0.142, -0.088, 0.231, 0.194, -0.119, 0.074, 0.205, -0.151],
  2: [0.138, -0.091, 0.228, 0.199, -0.115, 0.078, 0.201, -0.147],
  3: [0.145, -0.085, 0.235, 0.191, -0.122, 0.071, 0.208, -0.153],
};

function l2NormalizePreview(vec: number[]): number[] {
  const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

export function Step8TflitePipelineView() {
  const [mode, setMode] = useState<PipelineModeUi>('ENROLLMENT_MASTER_3_FRAMES');
  const [rotationDegrees, setRotationDegrees] = useState<RotationDeg>(270);
  const [embeddingDim, setEmbeddingDim] = useState<EmbeddingDim>(192);
  const [livenessPassed, setLivenessPassed] = useState<boolean>(true);
  const [collectedFrames, setCollectedFrames] = useState<number>(0);
  const [frameCounter, setFrameCounter] = useState<number>(0);
  const [lastInferenceMs, setLastInferenceMs] = useState<number>(-999);
  const [events, setEvents] = useState<FrameEvent[]>([]);

  const [selectedFileId, setSelectedFileId] = useState<string>(STEP8_ANDROID_FILES[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedFile =
    STEP8_ANDROID_FILES.find((file) => file.id === selectedFileId) ?? STEP8_ANDROID_FILES[0];

  const uprightDimensions = useMemo(() => {
    // Front camera sensor outputs 640x480 landscape; 90/270 rotates to 480x640 upright
    if (rotationDegrees === 0) {
      return { raw: '640 × 480', upright: '640 × 480', crop: '248 × 286 → 112 × 112' };
    }
    return { raw: '640 × 480', upright: '480 × 640', crop: '234 × 278 → 112 × 112' };
  }, [rotationDegrees]);

  const masterPreview = useMemo(() => {
    if (collectedFrames === 0) return null;
    const dims = 8;
    const avg = new Array<number>(dims).fill(0);
    for (let f = 1; f <= collectedFrames; f++) {
      const vec = SAMPLE_VECTORS[f];
      for (let i = 0; i < dims; i++) avg[i] += vec[i] / collectedFrames;
    }
    return l2NormalizePreview(avg);
  }, [collectedFrames]);

  const simulateSingleFrame = (stepMs: number) => {
    const nextIdx = frameCounter + 1;
    const nextTime = nextIdx * stepMs;
    setFrameCounter(nextIdx);

    if (mode === 'VERIFICATION_THROTTLED' && !livenessPassed) {
      setEvents((prev) => [
        {
          frameIndex: nextIdx,
          timestampMs: nextTime,
          outcome: 'AWAITING_LIVENESS',
          note: 'Blink check pending · imageProxy.close() called after ML Kit',
        },
        ...prev.slice(0, 7),
      ]);
      return;
    }

    if (mode === 'ENROLLMENT_MASTER_3_FRAMES' && collectedFrames >= 3) {
      setEvents((prev) => [
        {
          frameIndex: nextIdx,
          timestampMs: nextTime,
          outcome: 'THROTTLED_CLOSED',
          note: 'Master template already finalized (3/3) · imageProxy.close()',
        },
        ...prev.slice(0, 7),
      ]);
      return;
    }

    const minInterval = mode === 'ENROLLMENT_MASTER_3_FRAMES' ? 220 : 250;
    if (nextTime - lastInferenceMs < minInterval) {
      setEvents((prev) => [
        {
          frameIndex: nextIdx,
          timestampMs: nextTime,
          outcome: 'THROTTLED_CLOSED',
          note: `Within ${minInterval}ms cooldown · closed immediately to preserve 60fps UI`,
        },
        ...prev.slice(0, 7),
      ]);
      return;
    }

    setLastInferenceMs(nextTime);
    if (mode === 'ENROLLMENT_MASTER_3_FRAMES') {
      const nextCount = Math.min(3, collectedFrames + 1);
      setCollectedFrames(nextCount);
      setEvents((prev) => [
        {
          frameIndex: nextIdx,
          timestampMs: nextTime,
          outcome: 'TFLITE_DISPATCHED',
          note:
            nextCount < 3
              ? `112×112 RGB [-1f,1f] -> ${embeddingDim}-D L2 vec (${nextCount}/3 buffered)`
              : `Frame 3/3 averaged & L2-normalized -> AES-256-GCM Firestore commit`,
        },
        ...prev.slice(0, 7),
      ]);
    } else {
      setEvents((prev) => [
        {
          frameIndex: nextIdx,
          timestampMs: nextTime,
          outcome: 'TFLITE_DISPATCHED',
          note: `112×112 RGB [-1f,1f] -> ${embeddingDim}-D cosine similarity 0.914 (>= 0.78)`,
        },
        ...prev.slice(0, 7),
      ]);
    }
  };

  const simulateSixteenFrameBurst = () => {
    let localCount = collectedFrames;
    let localLastMs = lastInferenceMs;
    let localFrame = frameCounter;
    const minInterval = mode === 'ENROLLMENT_MASTER_3_FRAMES' ? 220 : 250;
    const burstEvents: FrameEvent[] = [];

    for (let i = 0; i < 16; i++) {
      localFrame += 1;
      const t = localFrame * 33; // ~30fps ImageAnalysis stream alongside 60fps Preview
      if (mode === 'VERIFICATION_THROTTLED' && !livenessPassed) {
        burstEvents.unshift({
          frameIndex: localFrame,
          timestampMs: t,
          outcome: 'AWAITING_LIVENESS',
          note: 'Blink check pending · imageProxy.close()',
        });
        continue;
      }
      if (mode === 'ENROLLMENT_MASTER_3_FRAMES' && localCount >= 3) {
        burstEvents.unshift({
          frameIndex: localFrame,
          timestampMs: t,
          outcome: 'THROTTLED_CLOSED',
          note: 'Master template locked (3/3) · imageProxy.close()',
        });
        continue;
      }
      if (t - localLastMs < minInterval) {
        burstEvents.unshift({
          frameIndex: localFrame,
          timestampMs: t,
          outcome: 'THROTTLED_CLOSED',
          note: `Throttled (<${minInterval}ms) · imageProxy.close()`,
        });
        continue;
      }
      localLastMs = t;
      if (mode === 'ENROLLMENT_MASTER_3_FRAMES') {
        localCount = Math.min(3, localCount + 1);
        burstEvents.unshift({
          frameIndex: localFrame,
          timestampMs: t,
          outcome: 'TFLITE_DISPATCHED',
          note:
            localCount === 3
              ? '3/3 master template averaged, normalized & RAM-zeroed'
              : `Frame ${localCount}/3 normalized (${embeddingDim}-D)`,
        });
      } else {
        burstEvents.unshift({
          frameIndex: localFrame,
          timestampMs: t,
          outcome: 'TFLITE_DISPATCHED',
          note: `Verified ${embeddingDim}-D cosine 0.914 >= 0.78`,
        });
      }
    }

    setFrameCounter(localFrame);
    setLastInferenceMs(localLastMs);
    setCollectedFrames(localCount);
    setEvents((prev) => [...burstEvents, ...prev].slice(0, 8));
  };

  const resetSimulation = () => {
    setCollectedFrames(0);
    setFrameCounter(0);
    setLastInferenceMs(-999);
    setEvents([]);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(selectedFile.code);
    setCopiedId(selectedFile.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-md border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Real-Time MobileFaceNet TFLite &amp; CameraX Frame Pipeline
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Non-blocking <code className="font-mono text-xs">ImageAnalysis</code> pipeline converting{' '}
              <code className="font-mono text-xs">YUV_420_888</code> frames to upright{' '}
              <code className="font-mono text-xs">112×112</code> RGB tensors, normalizing pixels to{' '}
              <code className="font-mono text-xs">[-1f, 1f]</code>, L2-normalizing embeddings, and
              guaranteeing <code className="font-mono text-xs">imageProxy.close()</code>.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('ENROLLMENT_MASTER_3_FRAMES');
                resetSimulation();
              }}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'ENROLLMENT_MASTER_3_FRAMES'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Enrollment · 3-Frame Master
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('VERIFICATION_THROTTLED');
                resetSimulation();
              }}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'VERIFICATION_THROTTLED'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Verification · 250ms Throttle
            </button>
          </div>
        </div>

        {/* Pipeline Stage Cards */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">Stage 1 · YUV_420_888</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {uprightDimensions.raw} → {uprightDimensions.upright}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              BT.601 integer decode + {rotationDegrees}° rotation &amp; front mirror
            </p>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">Stage 2 · Safe Crop &amp; Resize</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {uprightDimensions.crop}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              ML Kit boundingBox + 8% pad clamped via <code className="font-mono">coerceIn</code>
            </p>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">Stage 3 · Direct ByteBuffer</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              150,528 B · [-1f, 1f]
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Pre-allocated <code className="font-mono">(c - 127.5f) / 127.5f</code> + Mutex lock
            </p>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">Stage 4 · TFLite Output</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {embeddingDim}-D · ||v||₂ = 1.0000
            </p>
            <p className="mt-1 text-xs text-slate-600">
              XNNPACK 4 threads · Zeroed after AES-GCM / cosine check
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Simulator & Controls */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-md border border-slate-200 bg-white p-6 lg:col-span-5 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Frame Pipeline Simulator
            </h3>
            <span className="font-mono text-xs text-emerald-700 tabular-nums">
              Leaked ImageProxy: 0
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-xs font-medium text-slate-700">imageInfo.rotationDegrees</p>
              <div className="mt-1.5 flex gap-2">
                {([0, 90, 270] as RotationDeg[]).map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => setRotationDegrees(deg)}
                    className={`flex-1 rounded border px-3 py-1.5 font-mono text-xs font-medium tabular-nums ${
                      rotationDegrees === deg
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700">MobileFaceNet Output Vector</p>
              <div className="mt-1.5 flex gap-2">
                {([192, 128] as EmbeddingDim[]).map((dim) => (
                  <button
                    key={dim}
                    type="button"
                    onClick={() => setEmbeddingDim(dim)}
                    className={`flex-1 rounded border px-3 py-1.5 font-mono text-xs font-medium tabular-nums ${
                      embeddingDim === dim
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {dim}-D ({dim * 4} B)
                  </button>
                ))}
              </div>
            </div>

            {mode === 'VERIFICATION_THROTTLED' && (
              <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="text-xs font-medium text-slate-700">
                  ML Kit Blink Liveness Passed
                </span>
                <button
                  type="button"
                  onClick={() => setLivenessPassed((prev) => !prev)}
                  className={`rounded px-2.5 py-1 text-xs font-medium ${
                    livenessPassed
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-500 text-white'
                  }`}
                >
                  {livenessPassed ? 'PASSED' : 'AWAITING'}
                </button>
              </div>
            )}
          </div>

          {mode === 'ENROLLMENT_MASTER_3_FRAMES' && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">3-Frame Master Buffer</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {collectedFrames} / 3 frames
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-200">
                <div
                  className="h-full bg-blue-600 transition-all duration-200"
                  style={{ width: `${(collectedFrames / 3) * 100}%` }}
                />
              </div>
              {masterPreview && (
                <p className="font-mono text-[11px] text-slate-600 tabular-nums">
                  Master[0..7]: [{masterPreview.map((v) => v.toFixed(3)).join(', ')}, …]
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => simulateSingleFrame(80)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>Analyze 1 Frame</span>
            </button>
            <button
              type="button"
              onClick={simulateSixteenFrameBurst}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Run 16-Frame Stream</span>
            </button>
            <button
              type="button"
              onClick={resetSimulation}
              className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              aria-label="Reset pipeline simulation"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Frame Log Table */}
        <div className="rounded-md border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              CameraX Analyzer Frame Trace
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">
              Frames Seen: {frameCounter} · Preview Budget: 16.6 ms
            </span>
          </div>

          {events.length === 0 ? (
            <div className="mt-4 rounded-md border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Click <strong>Analyze 1 Frame</strong> or <strong>Run 16-Frame Stream</strong> to watch
              throttling, YUV conversion, and <code className="font-mono">imageProxy.close()</code> execution.
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 rounded-md border border-slate-200">
              {events.map((ev) => (
                <div
                  key={`${ev.frameIndex}-${ev.timestampMs}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-slate-500 tabular-nums">
                      #{String(ev.frameIndex).padStart(2, '0')} · {ev.timestampMs}ms
                    </span>
                    <span
                      className={`font-mono font-semibold ${
                        ev.outcome === 'TFLITE_DISPATCHED'
                          ? 'text-emerald-700'
                          : ev.outcome === 'AWAITING_LIVENESS'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {ev.outcome}
                    </span>
                  </div>
                  <span className="text-slate-600 truncate">{ev.note}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Kotlin Code Explorer */}
      <div className="rounded-md border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div className="flex flex-wrap gap-1.5">
            {STEP8_ANDROID_FILES.map((file) => {
              const active = file.id === selectedFile.id;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => setSelectedFileId(file.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {file.title}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copiedId === selectedFile.id ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Kotlin</span>
              </>
            )}
          </button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <p className="font-mono text-xs text-slate-500">{selectedFile.path}</p>
          <p className="mt-0.5 text-xs text-slate-700">{selectedFile.purpose}</p>
        </div>

        <pre className="overflow-x-auto p-5 font-mono text-xs leading-relaxed text-slate-800">
          <code>{selectedFile.code}</code>
        </pre>
      </div>
    </div>
  );
}
