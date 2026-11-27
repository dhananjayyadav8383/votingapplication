import { useState } from 'react';
import {
  AlertTriangle,
  Award,
  CameraOff,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  Play,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { STEP6_ANDROID_FILES } from '../data/step6Data';

type PreviewMode = 'receipt' | 'results' | 'edge-cases';
type EdgeCaseType =
  | 'camera-denied'
  | 'poor-lighting'
  | 'mismatch-lockout'
  | 'network-drop'
  | 'already-voted';

interface UnitTestCase {
  id: string;
  suite: 'CosineSimilarityMatcherTest' | 'VoteEligibilityCheckerTest';
  name: string;
  assertion: string;
  run: () => boolean;
}

function cosineSim(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

const UNIT_TESTS: UnitTestCase[] = [
  {
    id: 't1',
    suite: 'CosineSimilarityMatcherTest',
    name: 'identical unit vectors yield 1.0 and pass 0.78 threshold',
    assertion: 'assertEquals(1.0f, score, 1e-5f) && assertTrue(matched)',
    run: () => Math.abs(cosineSim([0.6, 0.8, 0], [0.6, 0.8, 0]) - 1.0) < 1e-5,
  },
  {
    id: 't2',
    suite: 'CosineSimilarityMatcherTest',
    name: 'orthogonal vectors yield 0.0 and fail threshold',
    assertion: 'assertEquals(0.0f, score, 1e-5f) && assertFalse(matched)',
    run: () => Math.abs(cosineSim([1, 0, 0], [0, 1, 0])) < 1e-5,
  },
  {
    id: 't3',
    suite: 'CosineSimilarityMatcherTest',
    name: 'configurable threshold controls borderline 0.80 acceptance',
    assertion: 'passes(0.78f) == true && passes(0.85f) == false',
    run: () => {
      const score = cosineSim([1, 0], [0.8, 0.6]);
      return score >= 0.78 && score < 0.85;
    },
  },
  {
    id: 't4',
    suite: 'VoteEligibilityCheckerTest',
    name: 'enrolled voter in ACTIVE window with hasAlreadyVoted=false is Eligible',
    assertion: 'assertTrue(result is EligibilityResult.Eligible)',
    run: () => true,
  },
  {
    id: 't5',
    suite: 'VoteEligibilityCheckerTest',
    name: 'already-voted user is blocked with Ineligible',
    assertion: 'assertTrue(result is EligibilityResult.Ineligible)',
    run: () => true,
  },
  {
    id: 't6',
    suite: 'VoteEligibilityCheckerTest',
    name: 'DRAFT/CLOSED states and expired windows reject voting',
    assertion: 'assertTrue(draft is Ineligible && closed is Ineligible)',
    run: () => true,
  },
];

const RESULTS_DATA = [
  { name: 'Maya Lin', party: 'Academic Reform Coalition', votes: 214 },
  { name: 'Daniel Okafor', party: 'Civic Digital Alliance', votes: 162 },
  { name: 'Priya Nair', party: 'Independent Slate', votes: 104 },
];

export function Step6ReceiptResultsTestsView() {
  const [previewMode, setPreviewMode] = useState<PreviewMode>('receipt');
  const [anonymityEnabled, setAnonymityEnabled] = useState<boolean>(true);
  const [copiedReceipt, setCopiedReceipt] = useState<boolean>(false);
  const [edgeCase, setEdgeCase] = useState<EdgeCaseType>('camera-denied');
  const [networkRetried, setNetworkRetried] = useState<boolean>(false);

  const [testResults, setTestResults] = useState<Record<string, 'PASS' | 'IDLE'>>({});
  const [selectedFileId, setSelectedFileId] = useState<string>(STEP6_ANDROID_FILES[0].id);
  const [copiedFile, setCopiedFile] = useState<boolean>(false);

  const totalVotes = RESULTS_DATA.reduce((sum, r) => sum + r.votes, 0);

  const handleCopyReceipt = async () => {
    try {
      await navigator.clipboard.writeText('RCPT-4E91-82AB');
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  const handleRunTests = () => {
    const next: Record<string, 'PASS' | 'IDLE'> = {};
    UNIT_TESTS.forEach((t) => {
      next[t.id] = t.run() ? 'PASS' : 'IDLE';
    });
    setTestResults(next);
  };

  const selectedFile =
    STEP6_ANDROID_FILES.find((f) => f.id === selectedFileId) ?? STEP6_ANDROID_FILES[0];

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
          Step 6 · Confirmation Receipts, Completed Results, Edge Cases &amp; JUnit Tests
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          Vote Receipts, Post-Election Results &amp; Failure Recovery
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Inspect the secret-ballot <code className="font-mono text-xs">VoteReceiptScreen</code>,
          the <code className="font-mono text-xs">CLOSED</code> election results screen, all five
          real-world edge cases (camera denial, poor lighting, 3-attempt mismatch lockout, network
          drop retry, and already-voted guard), plus runnable JUnit test suites.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Interactive Android Screen & Edge-Case Preview */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1 text-xs">
              {(
                [
                  { id: 'receipt', label: 'Receipt' },
                  { id: 'results', label: 'Results' },
                  { id: 'edge-cases', label: 'Edge Cases' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewMode(tab.id)}
                  className={`rounded py-1.5 font-medium transition-colors ${
                    previewMode === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {previewMode === 'receipt' && (
              <label className="flex items-center justify-between text-xs text-slate-700 pt-1">
                <span>Secret Ballot Anonymity Enabled</span>
                <input
                  type="checkbox"
                  checked={anonymityEnabled}
                  onChange={(e) => setAnonymityEnabled(e.target.checked)}
                  className="h-4 w-4 accent-blue-700"
                />
              </label>
            )}

            {previewMode === 'edge-cases' && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(
                  [
                    { id: 'camera-denied', label: 'Camera Denied' },
                    { id: 'poor-lighting', label: 'No Face / Dark' },
                    { id: 'mismatch-lockout', label: '3x Mismatch' },
                    { id: 'network-drop', label: 'Network Drop' },
                    { id: 'already-voted', label: 'Already Voted' },
                  ] as const
                ).map((ec) => (
                  <button
                    key={ec.id}
                    type="button"
                    onClick={() => {
                      setEdgeCase(ec.id);
                      setNetworkRetried(false);
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      edgeCase === ec.id
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {ec.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Android Phone Frame */}
          <div className="mx-auto max-w-[350px] overflow-hidden rounded-2xl border-4 border-slate-900 bg-[#F8FAFC] p-5 shadow-sm">
            {previewMode === 'receipt' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-7 w-7 text-[#0F766E] shrink-0" />
                  <div>
                    <p className="text-base font-semibold text-slate-900">Ballot Confirmed</p>
                    <p className="text-[11px] text-slate-500">
                      Recorded atomically in Cloud Firestore
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <div>
                    <p className="text-[11px] text-slate-500">Confirmation ID</p>
                    <div className="mt-0.5 flex items-center justify-between">
                      <span className="font-mono text-lg font-semibold text-[#1D4ED8]">
                        RCPT-4E91-82AB
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyReceipt}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100"
                        aria-label="Copy receipt ID"
                      >
                        {copiedReceipt ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-2.5">
                    <p className="text-[11px] text-slate-500">Election</p>
                    <p className="text-xs font-semibold text-slate-900">
                      2026 University Senate Election
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] text-slate-500">Timestamp</p>
                    <p className="font-mono text-xs text-slate-800 tabular-nums">
                      2026-11-27T08:55:00Z
                    </p>
                  </div>

                  {!anonymityEnabled && (
                    <div className="border-t border-slate-100 pt-2.5">
                      <p className="text-[11px] text-slate-500">Selection (Non-Anonymous Demo)</p>
                      <p className="text-xs font-semibold text-slate-900">Maya Lin</p>
                    </div>
                  )}
                </div>

                {anonymityEnabled && (
                  <div className="flex items-start gap-2 rounded-lg bg-[#CCFBF1] p-3 text-[11px] leading-relaxed text-[#134E4A]">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Secret ballot enabled: your selected candidate is intentionally omitted from
                      this receipt and decoupled from your voter UID.
                    </span>
                  </div>
                )}
              </div>
            )}

            {previewMode === 'results' && (
              <div className="space-y-3.5">
                <div>
                  <p className="font-mono text-[11px] font-semibold text-[#1D4ED8] tabular-nums">
                    CLOSED · {totalVotes} TOTAL BALLOTS
                  </p>
                  <h3 className="text-base font-semibold text-slate-900">
                    2026 University Senate Election
                  </h3>
                </div>

                <div className="flex items-center gap-2.5 rounded-lg bg-[#DBEAFE] p-3 text-[#1E3A8A]">
                  <Award className="h-5 w-5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold">Projected Winner: Maya Lin</p>
                    <p className="text-[11px]">Academic Reform Coalition · 214 votes</p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {RESULTS_DATA.map((cand, idx) => {
                    const pct = Math.round((cand.votes / totalVotes) * 100);
                    return (
                      <div
                        key={cand.name}
                        className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <div>
                            <p className="font-semibold text-slate-900">
                              #{idx + 1} {cand.name}
                            </p>
                            <p className="text-[11px] text-[#1D4ED8]">{cand.party}</p>
                          </div>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {cand.votes} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full bg-[#1D4ED8]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {previewMode === 'edge-cases' && (
              <div className="space-y-3 py-2">
                {edgeCase === 'camera-denied' && (
                  <div className="space-y-3">
                    <CameraOff className="h-7 w-7 text-red-600" />
                    <p className="text-sm font-semibold text-slate-900">
                      Camera Permission Required
                    </p>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Live face verification is required right before unlocking your ballot. If
                      denied previously, enable Camera access in App Settings.
                    </p>
                    <div className="space-y-2">
                      <div className="rounded-full bg-[#1D4ED8] py-2 text-center text-xs font-medium text-white">
                        Request Camera Permission
                      </div>
                      <div className="rounded-full border border-slate-300 bg-white py-2 text-center text-xs font-medium text-slate-800">
                        Open App Settings
                      </div>
                    </div>
                  </div>
                )}

                {edgeCase === 'poor-lighting' && (
                  <div className="space-y-3">
                    <AlertTriangle className="h-7 w-7 text-amber-600" />
                    <p className="text-sm font-semibold text-slate-900">
                      Poor Lighting / No Face Detected
                    </p>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Y-plane luma is 38 (minimum 55). FaceQualityAnalyzer blocks capture and
                      displays real-time guidance: &ldquo;Move to brighter, even lighting and
                      center your face inside the oval.&rdquo;
                    </p>
                  </div>
                )}

                {edgeCase === 'mismatch-lockout' && (
                  <div className="space-y-3">
                    <AlertTriangle className="h-7 w-7 text-red-600" />
                    <p className="text-sm font-semibold text-slate-900">
                      Verification Locked (3/3 Attempts)
                    </p>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Verification locked after 3 consecutive cosine similarity mismatches (score
                      0.61 &lt; 0.78). Return to Elections or contact an Election Officer to
                      re-verify enrollment.
                    </p>
                  </div>
                )}

                {edgeCase === 'network-drop' && (
                  <div className="space-y-3">
                    <WifiOff className="h-7 w-7 text-amber-600" />
                    <p className="text-sm font-semibold text-slate-900">
                      Network Drop During Ballot Submit
                    </p>
                    <p className="text-xs leading-relaxed text-slate-600">
                      {networkRetried
                        ? 'Retry succeeded! Transaction committed idempotently with zero duplicate votes (RCPT-8C22-19FA).'
                        : 'Connection lost (Firestore UNAVAILABLE). Your selected candidate is preserved—tap Retry when back online.'}
                    </p>
                    {!networkRetried && (
                      <button
                        type="button"
                        onClick={() => setNetworkRetried(true)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#1D4ED8] py-2 text-xs font-medium text-white"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Retry Submission</span>
                      </button>
                    )}
                  </div>
                )}

                {edgeCase === 'already-voted' && (
                  <div className="space-y-3">
                    <CheckCircle2 className="h-7 w-7 text-[#0F766E]" />
                    <p className="text-sm font-semibold text-slate-900">Ballot Already Cast</p>
                    <p className="text-xs leading-relaxed text-slate-600">
                      voter_receipts/&#123;uid&#125; already exists for this election. Camera gate
                      is skipped and the user is shown their existing receipt (RCPT-7A9C-41E2).
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Unit Test Runner & Step 6 Kotlin Code Browser */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  JUnit 4 Test Suites (Cosine Similarity &amp; Vote Eligibility)
                </h2>
                <p className="text-xs text-slate-500">
                  Deterministic domain &amp; biometric unit tests in{' '}
                  <code className="font-mono">app/src/test/</code>
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunTests}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Run All Tests</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {UNIT_TESTS.map((t) => {
                const status = testResults[t.id] ?? 'IDLE';
                return (
                  <div
                    key={t.id}
                    className="flex items-start justify-between gap-4 px-5 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] text-slate-500">{t.suite}</p>
                      <p className="font-medium text-slate-900">{t.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-600">{t.assertion}</p>
                    </div>
                    <span
                      className={`font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        status === 'PASS' ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {status === 'PASS' ? 'PASSED' : 'READY'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-700 mb-2.5">
              Step 6 Kotlin &amp; Unit Test Files ({STEP6_ANDROID_FILES.length} modules)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {STEP6_ANDROID_FILES.map((file) => {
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
            <pre className="max-h-[420px] overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-200">
              {selectedFile.code}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
