import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RotateCcw,
  ScanFace,
  Vote,
} from 'lucide-react';
import { STEP5_ANDROID_FILES } from '../data/step5Data';

type VoterStage = 'election-list' | 'face-gate' | 'ballot' | 'receipt';
type LivenessType = 'BLINK_BOTH_EYES' | 'TURN_HEAD_SLIGHTLY';

interface VoterElection {
  id: string;
  title: string;
  description: string;
  hasVoted: boolean;
  receiptCode?: string;
}

interface BallotCandidate {
  id: string;
  name: string;
  party: string;
  bio: string;
}

const CANDIDATES: BallotCandidate[] = [
  {
    id: 'c1',
    name: 'Maya Lin',
    party: 'Academic Reform Coalition',
    bio: '24/7 engineering lab access and open student budget ledgers.',
  },
  {
    id: 'c2',
    name: 'Daniel Okafor',
    party: 'Civic Digital Alliance',
    bio: 'Accessible campus transit and transparent senate voting records.',
  },
  {
    id: 'c3',
    name: 'Priya Nair',
    party: 'Independent Slate',
    bio: 'Expanding graduate research stipends and cross-faculty grants.',
  },
];

const INITIAL_ELECTIONS: VoterElection[] = [
  {
    id: 'elec_2026_senate',
    title: '2026 University Senate Election',
    description: 'Select one candidate for Student Body President.',
    hasVoted: false,
  },
  {
    id: 'elec_2026_library',
    title: 'Library Advisory Referendum',
    description: 'Select representative for extended academic library hours.',
    hasVoted: true,
    receiptCode: 'RCPT-7A9C-41E2',
  },
];

export function Step5VoterFlowView() {
  const [elections, setElections] = useState<VoterElection[]>(INITIAL_ELECTIONS);
  const [stage, setStage] = useState<VoterStage>('election-list');
  const [activeElectionId, setActiveElectionId] = useState<string>(INITIAL_ELECTIONS[0].id);

  // Face verification gate controls
  const [livenessType, setLivenessType] = useState<LivenessType>('BLINK_BOTH_EYES');
  const [livenessCompleted, setLivenessCompleted] = useState<boolean>(false);
  const [threshold, setThreshold] = useState<number>(0.78);
  const [probeScore, setProbeScore] = useState<number>(0.91);
  const [gateError, setGateError] = useState<string | null>(null);
  const [isCheckingMatch, setIsCheckingMatch] = useState<boolean>(false);

  // Ballot casting controls
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [lastReceipt, setLastReceipt] = useState<{
    receiptCode: string;
    castWindow: string;
  } | null>(null);

  // Source browser
  const [selectedFileId, setSelectedFileId] = useState<string>(STEP5_ANDROID_FILES[0].id);
  const [copiedFile, setCopiedFile] = useState<boolean>(false);

  const activeElection =
    elections.find((e) => e.id === activeElectionId) ?? elections[0];

  const handleOpenGate = (electionId: string) => {
    const target = elections.find((e) => e.id === electionId);
    if (!target || target.hasVoted) return;
    setActiveElectionId(electionId);
    setLivenessCompleted(false);
    setGateError(null);
    setSelectedCandidateId(null);
    setShowConfirmDialog(false);
    setStage('face-gate');
  };

  const handleRunCosineVerification = () => {
    if (!livenessCompleted) {
      setGateError(
        `Complete the liveness prompt (${
          livenessType === 'BLINK_BOTH_EYES' ? 'Blink both eyes' : 'Turn head slightly'
        }) before embedding comparison.`
      );
      return;
    }

    setGateError(null);
    setIsCheckingMatch(true);

    setTimeout(() => {
      setIsCheckingMatch(false);
      if (probeScore < threshold) {
        setGateError(
          `Cosine similarity ${probeScore.toFixed(2)} is below threshold ${threshold.toFixed(
            2
          )}. Ballot remains locked.`
        );
        return;
      }
      setStage('ballot');
    }, 500);
  };

  const handleConfirmCast = () => {
    if (!selectedCandidateId) return;
    setShowConfirmDialog(false);
    setIsSubmitting(true);

    setTimeout(() => {
      setIsSubmitting(false);
      const code = `RCPT-${Math.random().toString(16).slice(2, 6).toUpperCase()}-${Math.random()
        .toString(16)
        .slice(2, 6)
        .toUpperCase()}`;
      const now = new Date();
      now.setUTCMinutes(Math.floor(now.getUTCMinutes() / 5) * 5, 0, 0);
      const castWindow = now.toISOString().slice(0, 19) + 'Z';

      setElections((prev) =>
        prev.map((e) =>
          e.id === activeElectionId ? { ...e, hasVoted: true, receiptCode: code } : e
        )
      );
      setLastReceipt({ receiptCode: code, castWindow });
      setStage('receipt');
    }, 600);
  };

  const handleResetDemo = () => {
    setElections(INITIAL_ELECTIONS);
    setStage('election-list');
    setLivenessCompleted(false);
    setGateError(null);
    setSelectedCandidateId(null);
    setShowConfirmDialog(false);
    setLastReceipt(null);
  };

  const selectedFile =
    STEP5_ANDROID_FILES.find((f) => f.id === selectedFileId) ?? STEP5_ANDROID_FILES[0];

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
          Step 5 · Voter Election List, Live Face Verification Gate &amp; Ballot Casting
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          Biometric Ballot Unlock &amp; Atomic Single-Vote Enforcement
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Walk through the full Android Voter experience: verify single-vote eligibility on an
          active election, pass the CameraX + ML Kit liveness prompt and cosine similarity gate,
          confirm a candidate ballot, and receive a digital receipt ID. Once cast, re-voting in that
          election is locked.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Interactive Voter Flow Phone Preview & Gate Controls */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Verification Gate Controls
                </h2>
                <p className="font-mono text-xs text-blue-700 mt-0.5">stage: {stage}</p>
              </div>
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Demo</span>
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="block font-medium text-slate-700">Liveness Challenge</span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-md bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setLivenessType('BLINK_BOTH_EYES')}
                    className={`rounded py-1 font-medium transition-colors ${
                      livenessType === 'BLINK_BOTH_EYES'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Blink Eyes
                  </button>
                  <button
                    type="button"
                    onClick={() => setLivenessType('TURN_HEAD_SLIGHTLY')}
                    className={`rounded py-1 font-medium transition-colors ${
                      livenessType === 'TURN_HEAD_SLIGHTLY'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Turn Head
                  </button>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-slate-700">
                  <span>Cosine Threshold (Configurable)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {threshold.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.65}
                  max={0.92}
                  step={0.01}
                  value={threshold}
                  onChange={(e) => setThreshold(parseFloat(e.target.value))}
                  className="mt-1 w-full accent-blue-700"
                />
              </div>

              <div>
                <span className="block font-medium text-slate-700">Simulated Face Probe</span>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-md bg-slate-100 p-1">
                  {[
                    { label: 'Match (0.91)', score: 0.91 },
                    { label: 'Border (0.80)', score: 0.8 },
                    { label: 'Mismatch (0.61)', score: 0.61 },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setProbeScore(opt.score)}
                      className={`rounded py-1 font-mono text-[11px] transition-colors ${
                        probeScore === opt.score
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Android Phone Frame */}
          <div className="mx-auto max-w-[350px] overflow-hidden rounded-2xl border-4 border-slate-900 bg-[#F8FAFC] shadow-sm">
            {stage === 'election-list' && (
              <div className="p-4 space-y-3">
                <div className="border-b border-slate-200 pb-2.5">
                  <p className="text-sm font-semibold text-slate-900">Voter Ballots</p>
                  <p className="text-[11px] text-slate-500">
                    voter@university.edu · Face Enrolled
                  </p>
                </div>

                <p className="text-xs font-semibold text-slate-800">
                  Active Elections ({elections.length})
                </p>

                {elections.map((el) => (
                  <div
                    key={el.id}
                    className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5"
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-900">{el.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-600">{el.description}</p>
                    </div>

                    {el.hasVoted ? (
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#0F766E]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="font-mono">Voted · {el.receiptCode}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenGate(el.id)}
                        className="w-full rounded-full bg-[#1D4ED8] py-2 text-xs font-medium text-white hover:bg-blue-800"
                      >
                        Verify Face &amp; Vote
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {stage === 'face-gate' && (
              <div>
                <div className="relative flex h-56 flex-col items-center justify-center bg-slate-900 px-4">
                  <div className="absolute top-3 left-3 right-3 rounded bg-black/75 px-3 py-1.5 text-center text-[11px] text-white">
                    {livenessCompleted
                      ? 'Liveness verified. Ready to compare embedding.'
                      : livenessType === 'BLINK_BOTH_EYES'
                        ? 'Look at camera, then blink both eyes once.'
                        : 'Turn head slightly left/right, then face forward.'}
                  </div>
                  <div
                    className="mt-5 flex h-32 w-24 items-center justify-center rounded-full border-2"
                    style={{ borderColor: livenessCompleted ? '#16A34A' : '#F59E0B' }}
                  >
                    <ScanFace className="h-8 w-8 text-slate-200" />
                  </div>
                </div>

                <div className="bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between font-mono text-[11px] text-slate-600">
                    <span>Probe: {probeScore.toFixed(2)}</span>
                    <span>Threshold: {threshold.toFixed(2)}</span>
                  </div>

                  {!livenessCompleted ? (
                    <button
                      type="button"
                      onClick={() => {
                        setLivenessCompleted(true);
                        setGateError(null);
                      }}
                      className="w-full rounded-full border border-blue-700 bg-blue-50 py-2 text-xs font-medium text-blue-800 hover:bg-blue-100"
                    >
                      Simulate Liveness Action
                    </button>
                  ) : null}

                  {gateError && (
                    <div className="flex items-start gap-1.5 rounded bg-red-50 p-2 text-[11px] text-red-800">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{gateError}</span>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setStage('election-list')}
                      className="flex-1 rounded-full border border-slate-300 py-2 text-xs font-medium text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isCheckingMatch}
                      onClick={handleRunCosineVerification}
                      className="flex-[2] flex items-center justify-center rounded-full bg-[#1D4ED8] py-2 text-xs font-medium text-white hover:bg-blue-800"
                    >
                      {isCheckingMatch ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        'Match & Unlock Ballot'
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {stage === 'ballot' && (
              <div className="relative p-4 space-y-3">
                <div className="border-b border-slate-200 pb-2">
                  <p className="font-mono text-[11px] font-semibold text-[#0F766E]">
                    BIOMETRIC UNLOCKED ({probeScore.toFixed(2)})
                  </p>
                  <p className="text-sm font-semibold text-slate-900">{activeElection.title}</p>
                </div>

                <div className="space-y-2">
                  {CANDIDATES.map((cand) => {
                    const selected = selectedCandidateId === cand.id;
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => setSelectedCandidateId(cand.id)}
                        className={`w-full rounded-lg border p-3 text-left transition-colors ${
                          selected
                            ? 'border-[#1D4ED8] bg-blue-50/50'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs font-semibold text-slate-900">{cand.name}</p>
                            <p className="text-[11px] text-[#1D4ED8]">{cand.party}</p>
                          </div>
                          <span
                            className={`h-4 w-4 rounded-full border-2 ${
                              selected
                                ? 'border-[#1D4ED8] bg-[#1D4ED8]'
                                : 'border-slate-300 bg-white'
                            }`}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-slate-600">{cand.bio}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setStage('election-list')}
                    className="flex-1 rounded-full border border-slate-300 bg-white py-2 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!selectedCandidateId || isSubmitting}
                    onClick={() => setShowConfirmDialog(true)}
                    className="flex-[2] flex items-center justify-center rounded-full bg-[#1D4ED8] py-2 text-xs font-medium text-white disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      'Review & Cast Ballot'
                    )}
                  </button>
                </div>

                {showConfirmDialog && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-900/50 p-4">
                    <div className="w-full rounded-xl bg-white p-4 shadow-lg space-y-3">
                      <p className="text-sm font-semibold text-slate-900">
                        Confirm Ballot Submission
                      </p>
                      <p className="text-xs text-slate-600">
                        You selected{' '}
                        <span className="font-semibold text-slate-900">
                          {CANDIDATES.find((c) => c.id === selectedCandidateId)?.name}
                        </span>
                        . Once submitted, your vote is final and cannot be changed.
                      </p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowConfirmDialog(false)}
                          className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmCast}
                          className="rounded-full bg-[#1D4ED8] px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                        >
                          Confirm &amp; Submit
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {stage === 'receipt' && lastReceipt && (
              <div className="p-5 space-y-4">
                <div className="flex items-center gap-2 text-[#0F766E]">
                  <Vote className="h-6 w-6" />
                  <span className="text-sm font-semibold">Ballot Recorded</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Atomic transaction committed <code className="font-mono">voter_receipts</code>{' '}
                  and unlinkable <code className="font-mono">votes</code> documents.
                </p>
                <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1">
                  <p className="text-[11px] font-medium text-slate-500">Digital Receipt ID</p>
                  <p className="font-mono text-base font-semibold text-slate-900">
                    {lastReceipt.receiptCode}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    Window: {lastReceipt.castWindow}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStage('election-list')}
                  className="w-full rounded-full bg-[#1D4ED8] py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  Return to Elections
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Step 5 Kotlin Source Files */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-700 mb-2.5">
              Step 5 Kotlin Implementation Files ({STEP5_ANDROID_FILES.length} modules)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {STEP5_ANDROID_FILES.map((file) => {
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
            <pre className="max-h-[540px] overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-200">
              {selectedFile.code}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
