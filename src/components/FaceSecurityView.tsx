import { useState } from 'react';
import { EyeOff, KeyRound, ShieldCheck, SlidersHorizontal } from 'lucide-react';

interface ProbeScenario {
  id: string;
  label: string;
  similarity: number;
  livenessPassed: boolean;
  notes: string;
}

const PROBE_SCENARIOS: ProbeScenario[] = [
  {
    id: 'genuine-same-user',
    label: 'Genuine Voter (Good Lighting)',
    similarity: 0.91,
    livenessPassed: true,
    notes: 'Blink + slight yaw challenge passed; L2-normalized MobileFaceNet vector closely aligns.',
  },
  {
    id: 'genuine-glasses',
    label: 'Genuine Voter (Eyeglasses / Low Light)',
    similarity: 0.81,
    livenessPassed: true,
    notes: 'Slight occlusion reduces cosine score, still passes standard verification threshold.',
  },
  {
    id: 'printed-photo',
    label: 'Printed Photo / Phone Replay Attack',
    similarity: 0.89,
    livenessPassed: false,
    notes: '2D image matches face geometry, but active ML Kit liveness (blink + 3D head pose) rejects it.',
  },
  {
    id: 'impostor-lookalike',
    label: 'Different Person (Lookalike)',
    similarity: 0.62,
    livenessPassed: true,
    notes: 'Real live person, but cosine similarity falls below biometric decision boundary.',
  },
];

export function FaceSecurityView() {
  const [threshold, setThreshold] = useState<number>(0.78);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(PROBE_SCENARIOS[0].id);

  const selectedScenario =
    PROBE_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? PROBE_SCENARIOS[0];

  const isAccepted = selectedScenario.livenessPassed && selectedScenario.similarity >= threshold;

  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">
          Step 1 · Biometric Privacy & Template Protection
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          Why Encrypted Face Embeddings Replace Raw Face Photos
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Storing raw voter selfies in plain Firebase Storage creates an irreversible biometric
          breach risk: a leaked photo can be reused to spoof external systems or re-identify voters.
          Instead, FaceVote extracts mathematical embeddings in volatile RAM, discards the image,
          and persists only AES-256-GCM encrypted templates in an isolated collection.
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Plain Face Photo Storage vs. Encrypted Embedding Pipeline
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-6 py-3">Security Dimension</th>
                <th className="px-6 py-3">Plain Photos in Storage (Unsafe)</th>
                <th className="px-6 py-3">Encrypted Embeddings in face_templates/&#123;uid&#125;</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs leading-relaxed">
              <tr>
                <td className="px-6 py-3.5 font-semibold text-slate-900">Reversibility</td>
                <td className="px-6 py-3.5 text-slate-600">
                  Raw JPEG/PNG immediately exposes facial appearance if bucket URLs or backups leak.
                </td>
                <td className="px-6 py-3.5 text-slate-800">
                  192-D / 512-D float vector is non-invertible without specialized inversion attacks,
                  and ciphertext is AES-256-GCM encrypted at rest.
                </td>
              </tr>
              <tr>
                <td className="px-6 py-3.5 font-semibold text-slate-900">Revocation & Rotation</td>
                <td className="px-6 py-3.5 text-slate-600">
                  Cannot revoke a leaked face photograph; the biometric is permanently compromised.
                </td>
                <td className="px-6 py-3.5 text-slate-800">
                  Supports key rotation (<code className="font-mono">keyWrapId</code>), model version
                  upgrades, and instant template revocation (<code className="font-mono">REVOKED</code>).
                </td>
              </tr>
              <tr>
                <td className="px-6 py-3.5 font-semibold text-slate-900">Access Isolation</td>
                <td className="px-6 py-3.5 text-slate-600">
                  Often coupled with user profile URLs, accidentally fetched in admin roster lists.
                </td>
                <td className="px-6 py-3.5 text-slate-800">
                  Stored in <code className="font-mono">face_templates/&#123;uid&#125;</code>,
                  completely decoupled from <code className="font-mono">users/&#123;uid&#125;</code>.
                </td>
              </tr>
              <tr>
                <td className="px-6 py-3.5 font-semibold text-slate-900">Payload & Latency</td>
                <td className="px-6 py-3.5 text-slate-600">
                  300 KB – 2 MB uploads per check-in; high bandwidth and slow server inference.
                </td>
                <td className="px-6 py-3.5 text-slate-800">
                  ~812 bytes encrypted vector; sub-50 ms on-device LiteRT inference and comparison.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-slate-900">
            <EyeOff className="h-4 w-4 text-blue-700" />
            <h3 className="text-sm font-semibold">1. Volatile Memory Capture</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            CameraX <code className="font-mono">ImageAnalysis</code> processes YUV frames directly
            in RAM. Frames are never written to <code className="font-mono">MediaStore</code>,
            cache directories, or Firebase Storage, and bitmap buffers are recycled immediately after
            embedding extraction.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-slate-900">
            <ShieldCheck className="h-4 w-4 text-blue-700" />
            <h3 className="text-sm font-semibold">2. Active Liveness Gate</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            ML Kit Face Detection verifies randomized multi-frame prompts (eye blink probability
            transition + head Euler Y turn) before LiteRT MobileFaceNet computes the L2-normalized
            192-D embedding vector.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-slate-900">
            <KeyRound className="h-4 w-4 text-blue-700" />
            <h3 className="text-sm font-semibold">3. Envelope Encryption</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Float32 vectors are serialized to bytes, encrypted using AES-256-GCM with a unique 96-bit
            IV, and wrapped via Android Keystore (StrongBox/TEE) or Cloud KMS before saving to{' '}
            <code className="font-mono">face_templates/&#123;uid&#125;</code>.
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Cosine Similarity & Liveness Decision Simulator
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Test how the verification gate combines active liveness with L2-normalized cosine
              similarity (<span className="font-mono">cos(A, B) = A · B</span>).
            </p>
          </div>
          <div className="flex items-center gap-3">
            <SlidersHorizontal className="h-4 w-4 text-slate-500" />
            <label htmlFor="threshold-slider" className="text-xs font-medium text-slate-700">
              Threshold:
            </label>
            <input
              id="threshold-slider"
              type="range"
              min={0.6}
              max={0.95}
              step={0.01}
              value={threshold}
              onChange={(e) => setThreshold(parseFloat(e.target.value))}
              className="w-32 accent-blue-700"
            />
            <span className="w-12 font-mono text-xs font-semibold text-slate-900 tabular-nums text-right">
              {threshold.toFixed(2)}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-6 space-y-2">
            {PROBE_SCENARIOS.map((scenario) => {
              const active = scenario.id === selectedScenario.id;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => setSelectedScenarioId(scenario.id)}
                  className={`w-full rounded-md border px-4 py-3 text-left transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm font-medium text-slate-900">{scenario.label}</span>
                    <span className="font-mono text-xs text-slate-600 tabular-nums">
                      score {scenario.similarity.toFixed(2)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-6 rounded-md border border-slate-200 bg-slate-50 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <span className="text-xs font-semibold text-slate-700">Gate Evaluation</span>
              <span
                className={`font-mono text-xs font-semibold ${
                  isAccepted ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {isAccepted ? 'BALLOT UNLOCKED' : 'ACCESS DENIED'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-slate-500">Active Liveness</p>
                <p
                  className={`mt-1 font-mono font-semibold ${
                    selectedScenario.livenessPassed ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {selectedScenario.livenessPassed ? 'PASSED' : 'FAILED (SPOOF)'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Cosine Similarity</p>
                <p className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
                  {selectedScenario.similarity.toFixed(2)} vs {threshold.toFixed(2)} min
                </p>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-600">{selectedScenario.notes}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
