import { useState } from 'react';
import { Check, Copy, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import { STEP10_FILES } from '../data/step10Data';

type RoomPresetId = 'studio' | 'lecture' | 'backlit';

interface RoomPreset {
  id: RoomPresetId;
  label: string;
  similarity: number;
  yaw: number;
  pitch: number;
  roll: number;
  leftEye: number;
  rightEye: number;
  luma: number;
}

const ROOM_PRESETS: RoomPreset[] = [
  {
    id: 'studio',
    label: 'Bright Room',
    similarity: 0.918,
    yaw: 2,
    pitch: -1,
    roll: 0,
    leftEye: 96,
    rightEye: 95,
    luma: 142,
  },
  {
    id: 'lecture',
    label: 'Dim Lecture Hall',
    similarity: 0.804,
    yaw: -5,
    pitch: 3,
    roll: -2,
    leftEye: 88,
    rightEye: 86,
    luma: 68,
  },
  {
    id: 'backlit',
    label: 'Backlit Window',
    similarity: 0.742,
    yaw: 7,
    pitch: -4,
    roll: 3,
    leftEye: 79,
    rightEye: 81,
    luma: 52,
  },
];

const SEEDED_CANDIDATES = [
  {
    name: 'Maya Lin',
    symbol: 'Academic Reform Coalition ✦',
    bio: '24/7 engineering lab access, open departmental budgets, and expanded research stipends.',
  },
  {
    name: 'Daniel Okafor',
    symbol: 'Civic Digital Alliance ◈',
    bio: 'Campus-wide transit passes, transparent senate voting records, and faster student aid.',
  },
  {
    name: 'Priya Nair',
    symbol: 'Sustainability First ❖',
    bio: '100% renewable campus microgrid transition, zero-waste dining halls, and bike-share hubs.',
  },
  {
    name: 'Lucas Morales',
    symbol: 'Independent Campus Voice ▲',
    bio: 'Student housing rent caps, peer mental-health hubs, and weekend library extensions.',
  },
];

export function Step10DemoToolsView() {
  const [seeded, setSeeded] = useState<boolean>(true);
  const [hudEnabled, setHudEnabled] = useState<boolean>(true);
  const [threshold, setThreshold] = useState<number>(0.78);
  const [roomId, setRoomId] = useState<RoomPresetId>('lecture');
  const [demoEnrolled, setDemoEnrolled] = useState<boolean>(true);
  const [demoHasVoted, setDemoHasVoted] = useState<boolean>(true);
  const [resetLog, setResetLog] = useState<string>(
    'Demo account ready · Student Council General Election 2026 seeded.'
  );

  const [selectedFileId, setSelectedFileId] = useState<string>(STEP10_FILES[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const room = ROOM_PRESETS.find((r) => r.id === roomId) ?? ROOM_PRESETS[0];
  const matchesThreshold = room.similarity >= threshold;
  const selectedFile = STEP10_FILES.find((f) => f.id === selectedFileId) ?? STEP10_FILES[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(selectedFile.code);
    setCopiedId(selectedFile.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Seed Sample Election Card */}
        <div className="rounded-md border border-slate-200 bg-white p-6 lg:col-span-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Admin One-Click Seed Sample Election
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Populates Firestore in one atomic batch with an ACTIVE election and 4 candidates.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSeeded(true);
                setResetLog(
                  'Batch committed: Student Council General Election 2026 + 4 candidates (ACTIVE).'
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Seed Sample Election</span>
            </button>
          </div>

          {seeded ? (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">
                  Student Council General Election 2026
                </span>
                <span className="font-mono font-semibold text-emerald-700">ACTIVE · 48h</span>
              </div>
              <div className="divide-y divide-slate-200 rounded border border-slate-200 bg-white">
                {SEEDED_CANDIDATES.map((cand, idx) => (
                  <div key={cand.name} className="px-3 py-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">
                        {idx + 1}. {cand.name}
                      </span>
                      <span className="font-mono text-blue-700">{cand.symbol}</span>
                    </div>
                    <p className="mt-0.5 text-slate-600">{cand.bio}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Live Biometric Debug HUD & Threshold Calibrator */}
        <div className="rounded-md border border-slate-200 bg-white p-6 lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-slate-700" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Biometric Debug HUD &amp; Calibration
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setHudEnabled((prev) => !prev)}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                hudEnabled ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {hudEnabled ? 'HUD: ON' : 'HUD: OFF'}
            </button>
          </div>

          <div className="flex gap-2">
            {ROOM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setRoomId(preset.id)}
                className={`flex-1 rounded border px-2.5 py-1.5 text-xs font-medium ${
                  roomId === preset.id
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {hudEnabled ? (
            <div className="rounded-lg bg-slate-900 p-4 text-slate-100 space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-blue-300">BIOMETRIC DEBUG HUD</span>
                <span className="text-slate-300 tabular-nums">Luma {room.luma}</span>
              </div>

              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className={matchesThreshold ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                  Cosine: {room.similarity.toFixed(3)} ({(room.similarity * 100).toFixed(1)}%) —{' '}
                  {matchesThreshold ? 'PASS' : 'BELOW THRESHOLD'}
                </span>
                <span className="text-amber-300">Threshold: {threshold.toFixed(2)}</span>
              </div>

              <input
                type="range"
                min={0.7}
                max={0.95}
                step={0.01}
                value={threshold}
                onChange={(e) => setThreshold(parseFloat(e.target.value))}
                className="w-full accent-blue-500"
                aria-label="Similarity threshold slider"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300 tabular-nums">
                <span>
                  Yaw {room.yaw}° · Pitch {room.pitch}° · Roll {room.roll}°
                </span>
                <span>
                  Eyes L {room.leftEye}% · R {room.rightEye}%
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Debug HUD hidden (production verification view). Toggle HUD ON to calibrate lighting.
            </div>
          )}

          {/* Reset My Vote / Re-enroll Face Utility */}
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-900">Developer Demo Reset Utility</span>
              <span className="font-mono text-slate-600">
                isFaceEnrolled={String(demoEnrolled)} · hasVoted={String(demoHasVoted)}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setDemoHasVoted(false);
                  setResetLog(
                    'Reset My Vote: deleted votes/student_council_2026_demo_uid (vivaDemoResetEnabled == true).'
                  );
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset My Vote</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDemoEnrolled(false);
                  setResetLog(
                    'Re-enroll Face: templateStatus=RESET_PENDING, users/{uid}.isFaceEnrolled=false -> routing to Face Enrollment.'
                  );
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Re-enroll Face</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDemoEnrolled(true);
                  setDemoHasVoted(true);
                  setResetLog('Restored completed demo voter state.');
                }}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                Restore Demo
              </button>
            </div>
            <p className="font-mono text-[11px] text-slate-600">{resetLog}</p>
          </div>
        </div>
      </div>

      {/* Kotlin Code Browser */}
      <div className="rounded-md border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div className="flex flex-wrap gap-1.5">
            {STEP10_FILES.map((file) => {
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
                <span>Copy Code</span>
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
