import { useState } from 'react';
import { ArrowDown, Check, Copy, Layers, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { ARCHITECTURE_LAYERS, LayerNode } from '../data/architectureData';

const LAYER_ICONS: Record<string, typeof Smartphone> = {
  'ui-compose': Smartphone,
  'biometric-pipeline': ShieldCheck,
  'domain-data': Layers,
  'firebase-backend': Lock,
};

export function ArchitectureView() {
  const [selectedId, setSelectedId] = useState<string>(ARCHITECTURE_LAYERS[0].id);
  const [copiedPkg, setCopiedPkg] = useState<string | null>(null);

  const selectedLayer: LayerNode =
    ARCHITECTURE_LAYERS.find((l) => l.id === selectedId) ?? ARCHITECTURE_LAYERS[0];

  const handleCopyPackage = async (pkg: string) => {
    try {
      await navigator.clipboard.writeText(pkg);
      setCopiedPkg(pkg);
      setTimeout(() => setCopiedPkg(null), 1500);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">
          Step 1 · Android Client & Firebase Backend Topology
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          System Architecture & Trust Boundaries
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          A four-layer clean architecture built with Kotlin, Jetpack Compose, on-device ML Kit and
          LiteRT biometrics, and Firebase. Raw camera frames stay strictly inside volatile device
          memory, while ballot anonymity and one-vote-per-user invariants are enforced atomically
          inside the Firebase trust boundary.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5 space-y-3">
          {ARCHITECTURE_LAYERS.map((node, index) => {
            const Icon = LAYER_ICONS[node.id] ?? Layers;
            const isSelected = node.id === selectedId;
            return (
              <div key={node.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(node.id)}
                  className={`w-full text-left rounded-lg border p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isSelected
                      ? 'border-blue-600 bg-white shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">{node.layer}</p>
                      <h2 className="mt-1 text-base font-semibold text-slate-900">
                        {node.title}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">{node.stack}</p>
                    </div>
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
                        isSelected
                          ? 'border-blue-200 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                </button>
                {index < ARCHITECTURE_LAYERS.length - 1 && (
                  <div className="flex justify-center py-1.5 text-slate-400" aria-hidden="true">
                    <ArrowDown className="h-4 w-4" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6">
          <div className="border-b border-slate-200 pb-4">
            <p className="text-xs font-medium text-blue-700">{selectedLayer.layer}</p>
            <h2 className="mt-1 text-xl font-semibold text-slate-900">{selectedLayer.title}</h2>
            <p className="mt-1 text-xs font-mono text-slate-500">{selectedLayer.stack}</p>
          </div>

          <div className="mt-5 space-y-6">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">Architectural Role</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {selectedLayer.summary}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-900">Core Responsibilities</h3>
              <ul className="mt-2 space-y-2">
                {selectedLayer.responsibilities.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700"
                  >
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold text-slate-900">Security & Trust Boundary</p>
              <p className="mt-1 text-sm text-slate-700">{selectedLayer.trustBoundary}</p>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-900">Module / Package Targets</h3>
              <div className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200">
                {selectedLayer.kotlinPackages.map((pkg) => (
                  <div
                    key={pkg}
                    className="flex items-center justify-between gap-4 px-3 py-2 text-xs"
                  >
                    <code className="font-mono text-slate-800 truncate">{pkg}</code>
                    <button
                      type="button"
                      onClick={() => handleCopyPackage(pkg)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
                    >
                      {copiedPkg === pkg ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">
          End-to-End Biometric Ballot Flow
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="border-t border-slate-200 pt-3">
            <p className="text-xs font-mono font-medium text-slate-500 tabular-nums">01 / Auth</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">Role & Eligibility</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Firebase Auth issues JWT with VOTER claim. App Check verifies Play Integrity device
              attestation.
            </p>
          </div>
          <div className="border-t border-slate-200 pt-3">
            <p className="text-xs font-mono font-medium text-slate-500 tabular-nums">02 / Liveness</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">RAM-Only Face Probe</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              CameraX + ML Kit validate blink and head-pose challenge; LiteRT computes 192-D float
              vector.
            </p>
          </div>
          <div className="border-t border-slate-200 pt-3">
            <p className="text-xs font-mono font-medium text-slate-500 tabular-nums">03 / Match</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">Template Comparison</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Encrypted vector in face_templates/&#123;uid&#125; is unwrapped; cosine similarity
              threshold unlocks ballot.
            </p>
          </div>
          <div className="border-t border-slate-200 pt-3">
            <p className="text-xs font-mono font-medium text-slate-500 tabular-nums">04 / Commit</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">Split-Collection Cast</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Cloud Function atomically writes voter_receipts/&#123;uid&#125; and unlinkable
              votes/&#123;ballotId&#125;.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
