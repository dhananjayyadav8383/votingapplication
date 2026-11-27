import { useState } from 'react';
import { AlertCircle, CheckCircle2, RotateCcw, ShieldAlert } from 'lucide-react';

type ElectionStatus = 'DRAFT' | 'ACTIVE' | 'CLOSED';

interface SimVoter {
  uid: string;
  name: string;
}

interface SimCandidate {
  id: string;
  name: string;
  party: string;
}

interface VoterReceiptRecord {
  uid: string;
  hasVoted: boolean;
  votedAt: string;
  receiptCode: string;
}

interface AnonymousVoteRecord {
  ballotId: string;
  candidateId: string;
  castWindowBucket: string;
  ballotIntegrityHmac: string;
}

const VOTERS: SimVoter[] = [
  { uid: 'usr_9f82a1c4e7', name: 'Aarav Mehta' },
  { uid: 'usr_3b17e8d2a9', name: 'Elena Vance' },
  { uid: 'usr_7c41d0f8b2', name: 'Marcus Chen' },
];

const CANDIDATES: SimCandidate[] = [
  { id: 'cand_01_daniel_okafor', name: 'Daniel Okafor', party: 'Civic Digital Alliance' },
  { id: 'cand_02_maya_lin', name: 'Maya Lin', party: 'Academic Reform Coalition' },
  { id: 'cand_03_priya_nair', name: 'Priya Nair', party: 'Independent Slate' },
];

function makeUuid(): string {
  const hex = () => Math.floor(Math.random() * 0xffff).toString(16).padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-9${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

export function PrivacySimulatorView() {
  const [electionStatus, setElectionStatus] = useState<ElectionStatus>('ACTIVE');
  const [selectedVoterUid, setSelectedVoterUid] = useState<string>(VOTERS[0].uid);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(CANDIDATES[1].id);
  const [faceVerified, setFaceVerified] = useState<boolean>(true);
  const [receipts, setReceipts] = useState<VoterReceiptRecord[]>([]);
  const [votes, setVotes] = useState<AnonymousVoteRecord[]>([]);
  const [outcome, setOutcome] = useState<{
    ok: boolean;
    code: string;
    message: string;
  } | null>(null);

  const handleCastBallot = () => {
    if (electionStatus !== 'ACTIVE') {
      setOutcome({
        ok: false,
        code: 'failed-precondition',
        message: `Rejected by Cloud Function: Election is in ${electionStatus} state. Votes are only accepted when status == ACTIVE.`,
      });
      return;
    }

    if (!faceVerified) {
      setOutcome({
        ok: false,
        code: 'VERIFY_FAIL',
        message:
          'Rejected before transaction: On-device active liveness or cosine similarity check failed (< 0.78). Event logged to audit_logs.',
      });
      return;
    }

    const alreadyVoted = receipts.some((r) => r.uid === selectedVoterUid);
    if (alreadyVoted) {
      setOutcome({
        ok: false,
        code: 'already-exists',
        message: `Blocked by atomic transaction: elections/elec_2026/voter_receipts/${selectedVoterUid} already exists. One vote per user per election enforced.`,
      });
      return;
    }

    const now = new Date();
    const flooredMins = Math.floor(now.getUTCMinutes() / 5) * 5;
    const bucketDate = new Date(now);
    bucketDate.setUTCMinutes(flooredMins, 0, 0);
    const castWindowBucket = bucketDate.toISOString().slice(0, 19) + 'Z';

    const receiptCode = `RCPT-${Math.random().toString(16).slice(2, 6).toUpperCase()}-${Math.random()
      .toString(16)
      .slice(2, 6)
      .toUpperCase()}`;

    const ballotId = makeUuid();
    const hmac = Array.from({ length: 16 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');

    setReceipts((prev) => [
      {
        uid: selectedVoterUid,
        hasVoted: true,
        votedAt: now.toISOString().slice(0, 19) + 'Z',
        receiptCode,
      },
      ...prev,
    ]);

    // Store votes in shuffled order so visual position cannot correlate with receipt order
    setVotes((prev) => {
      const next = [
        ...prev,
        {
          ballotId,
          candidateId: selectedCandidateId,
          castWindowBucket,
          ballotIntegrityHmac: `${hmac}...`,
        },
      ];
      return next.sort((a, b) => a.ballotId.localeCompare(b.ballotId));
    });

    setOutcome({
      ok: true,
      code: 'COMMITTED',
      message: `Atomic transaction succeeded. Participation locked in voter_receipts/${selectedVoterUid} while ballot ${ballotId.slice(
        0,
        8
      )}... was written without any voter UID.`,
    });
  };

  const handleReset = () => {
    setReceipts([]);
    setVotes([]);
    setOutcome(null);
  };

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">
          Step 1 · Split-Collection Ballot Privacy Pattern
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          One Vote Per User Without Linking Identity to Choice
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Storing <code className="font-mono text-xs text-slate-800">uid</code> inside the{' '}
          <code className="font-mono text-xs text-slate-800">votes</code> document makes it trivial
          for an administrator or database leak to see how someone voted. Instead, an atomic
          Firestore transaction writes to two decoupled collections simultaneously.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">Transaction Simulator</h2>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              1. Election Lifecycle State
            </label>
            <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-md bg-slate-100 p-1">
              {(['DRAFT', 'ACTIVE', 'CLOSED'] as ElectionStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setElectionStatus(status)}
                  className={`rounded py-1.5 text-xs font-mono font-medium transition-colors ${
                    electionStatus === status
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              2. Authenticated Voter (Firebase Auth UID)
            </label>
            <select
              value={selectedVoterUid}
              onChange={(e) => setSelectedVoterUid(e.target.value)}
              className="mt-2 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {VOTERS.map((v) => (
                <option key={v.uid} value={v.uid}>
                  {v.name} ({v.uid})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              3. Face Liveness & Embedding Match
            </label>
            <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-md bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setFaceVerified(true)}
                className={`rounded py-1.5 text-xs font-medium transition-colors ${
                  faceVerified
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Verified (0.91)
              </button>
              <button
                type="button"
                onClick={() => setFaceVerified(false)}
                className={`rounded py-1.5 text-xs font-medium transition-colors ${
                  !faceVerified
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Spoof / Mismatch
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              4. Candidate Selection
            </label>
            <div className="mt-2 space-y-2">
              {CANDIDATES.map((cand) => (
                <label
                  key={cand.id}
                  className={`flex cursor-pointer items-center justify-between rounded-md border px-3 py-2.5 text-sm transition-colors ${
                    selectedCandidateId === cand.id
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div>
                    <p className="font-medium text-slate-900">{cand.name}</p>
                    <p className="text-xs text-slate-500">{cand.party}</p>
                  </div>
                  <input
                    type="radio"
                    name="sim-candidate"
                    checked={selectedCandidateId === cand.id}
                    onChange={() => setSelectedCandidateId(cand.id)}
                    className="h-4 w-4 text-blue-600"
                  />
                </label>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCastBallot}
            className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
          >
            Simulate castBallot() Transaction
          </button>

          {outcome && (
            <div
              className={`rounded-md border p-3 text-xs leading-relaxed ${
                outcome.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {outcome.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                )}
                <div>
                  <p className="font-mono font-semibold">{outcome.code}</p>
                  <p className="mt-1">{outcome.message}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <p className="font-mono text-xs font-semibold text-slate-900">
                  elections/elec_2026/voter_receipts/&#123;uid&#125;
                </p>
                <p className="text-xs text-slate-500">
                  Keyed by UID to enforce 1 vote per user · Zero candidateId stored
                </p>
              </div>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {receipts.length} docs
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {receipts.length === 0 ? (
                <div className="px-5 py-6 text-center text-xs text-slate-500">
                  No participation receipts committed yet. Run a simulation on the left.
                </div>
              ) : (
                receipts.map((r) => (
                  <div
                    key={r.uid}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
                  >
                    <div className="font-mono">
                      <span className="font-semibold text-slate-900">{r.uid}</span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="text-slate-600">hasVoted: true</span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="text-slate-600">{r.receiptCode}</span>
                    </div>
                    <span className="font-mono text-slate-500 tabular-nums">{r.votedAt}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <p className="font-mono text-xs font-semibold text-slate-900">
                  elections/elec_2026/votes/&#123;randomBallotId&#125;
                </p>
                <p className="text-xs text-slate-500">
                  Sorted by random UUIDv4 + 5-min coarse time bucket · Zero UID stored
                </p>
              </div>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {votes.length} docs
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {votes.length === 0 ? (
                <div className="px-5 py-6 text-center text-xs text-slate-500">
                  Anonymous ballot box is empty.
                </div>
              ) : (
                votes.map((v) => (
                  <div
                    key={v.ballotId}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
                  >
                    <div className="font-mono">
                      <span className="text-slate-500">{v.ballotId.slice(0, 13)}...</span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="font-semibold text-blue-700">{v.candidateId}</span>
                    </div>
                    <div className="font-mono text-slate-500 tabular-nums">
                      bucket: {v.castWindowBucket}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-slate-700" />
              <div className="space-y-2 text-xs leading-relaxed text-slate-600">
                <p className="font-semibold text-slate-900 text-sm">
                  Why Timing Buckets & Random Doc IDs Matter
                </p>
                <p>
                  Even if <code className="font-mono text-slate-800">uid</code> is omitted from{' '}
                  <code className="font-mono text-slate-800">votes</code>, storing exact
                  millisecond timestamps or sequential auto-IDs in both collections allows
                  correlation attacks. By rounding{' '}
                  <code className="font-mono text-slate-800">castWindowBucket</code> to 5-minute
                  windows and using UUIDv4 document IDs (which Firestore stores in lexicographical
                  UUID order), individual votes cannot be matched back to{' '}
                  <code className="font-mono text-slate-800">voter_receipts</code>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
