import { useMemo, useState } from 'react';
import { Check, Copy, Lock, ShieldCheck } from 'lucide-react';
import { STEP9_FILES } from '../data/step9Data';

type AuthChoice = 'unauthenticated' | 'voter' | 'admin';

interface RuleEvalCase {
  id: string;
  actor: 'Voter (enrolled)' | 'Voter (unenrolled)' | 'Admin';
  operation: string;
  targetPath: string;
  allowed: boolean;
  clause: string;
}

const RULE_MATRIX: RuleEvalCase[] = [
  {
    id: 'vote-first',
    actor: 'Voter (enrolled)',
    operation: 'runTransaction: create votes/elec_2026_usr_91 + candidate.voteCount + 1',
    targetPath: 'votes/elec_2026_usr_91',
    allowed: true,
    clause: 'isEnrolledVoter() && voteId == electionId + "_" + uid && !exists(votes/$(voteId))',
  },
  {
    id: 'vote-repeat',
    actor: 'Voter (enrolled)',
    operation: 'Second vote attempt in same election',
    targetPath: 'votes/elec_2026_usr_91',
    allowed: false,
    clause: 'DENIED: !exists(/votes/elec_2026_usr_91) fails and update/delete are universally false',
  },
  {
    id: 'vote-spoof-id',
    actor: 'Voter (enrolled)',
    operation: 'Create vote with random doc ID instead of ${electionId}_${uid}',
    targetPath: 'votes/random_uuid_999',
    allowed: false,
    clause: 'DENIED: voteId == (request.resource.data.electionId + "_" + request.auth.uid) fails',
  },
  {
    id: 'face-write-once',
    actor: 'Voter (unenrolled)',
    operation: 'Initial create encrypted embedding',
    targetPath: 'face_templates/usr_91',
    allowed: true,
    clause: 'isOwner(uid) && isVoter() && !exists(face_templates/$(uid))',
  },
  {
    id: 'face-overwrite-blocked',
    actor: 'Voter (enrolled)',
    operation: 'Overwrite face embedding without admin reset',
    targetPath: 'face_templates/usr_91',
    allowed: false,
    clause: 'DENIED: resource.data.templateStatus == "ACTIVE" != "RESET_PENDING"',
  },
  {
    id: 'admin-election',
    actor: 'Admin',
    operation: 'Create or update election & candidates',
    targetPath: 'elections/elec_2026',
    allowed: true,
    clause: 'isAdmin() == true via token.role == "ADMIN" or users/{uid}.role == "ADMIN"',
  },
  {
    id: 'voter-election-blocked',
    actor: 'Voter (enrolled)',
    operation: 'Create or modify election document',
    targetPath: 'elections/elec_2026',
    allowed: false,
    clause: 'DENIED: elections create/delete require isAdmin()',
  },
];

export function Step9NavigationRulesView() {
  const [authChoice, setAuthChoice] = useState<AuthChoice>('voter');
  const [isFaceEnrolled, setIsFaceEnrolled] = useState<boolean>(false);
  const [hasVotedInDemo, setHasVotedInDemo] = useState<boolean>(false);
  const [candidateVotes, setCandidateVotes] = useState<number>(194);
  const [viewingReceipt, setViewingReceipt] = useState<boolean>(false);
  const [reentryBlockedMessage, setReentryBlockedMessage] = useState<string | null>(null);

  const [selectedRuleId, setSelectedRuleId] = useState<string>(RULE_MATRIX[0].id);
  const [selectedFileId, setSelectedFileId] = useState<string>(STEP9_FILES[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const resolvedRoute = useMemo(() => {
    if (authChoice === 'unauthenticated') {
      return {
        state: 'AppDestinationState.Unauthenticated',
        route: 'auth/sign_in',
        screen: 'Sign-In Screen',
      };
    }
    if (authChoice === 'admin') {
      return {
        state: 'AppDestinationState.AdminConsole',
        route: 'admin/dashboard',
        screen: 'Admin Console',
      };
    }
    if (!isFaceEnrolled) {
      return {
        state: 'AppDestinationState.VoterNeedsFaceEnrollment',
        route: 'voter/face_enrollment',
        screen: 'Face Enrollment (3-Frame Master)',
      };
    }
    return {
      state: 'AppDestinationState.VoterDashboard',
      route: 'voter/home',
      screen: 'Voter Dashboard',
    };
  }, [authChoice, isFaceEnrolled]);

  const selectedRule =
    RULE_MATRIX.find((item) => item.id === selectedRuleId) ?? RULE_MATRIX[0];
  const selectedFile =
    STEP9_FILES.find((file) => file.id === selectedFileId) ?? STEP9_FILES[0];

  const handleCastDemoVote = () => {
    if (hasVotedInDemo) {
      setReentryBlockedMessage(
        'Ballot re-entry blocked by AppViewModel & firestore.rules (votes/elec_2026_usr_91 already exists).'
      );
      return;
    }
    setHasVotedInDemo(true);
    setCandidateVotes((prev) => prev + 1);
    setViewingReceipt(true);
    setReentryBlockedMessage(null);
  };

  const handleResetDemoFlow = () => {
    setHasVotedInDemo(false);
    setCandidateVotes(194);
    setViewingReceipt(false);
    setReentryBlockedMessage(null);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(selectedFile.code);
    setCopiedId(selectedFile.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="space-y-6">
      {/* Launch Routing & StateFlow Synchronizer */}
      <div className="rounded-md border border-slate-200 bg-white p-6">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          AppViewModel Launch Routing &amp; Real-Time State Synchronization
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Single <code className="font-mono text-xs">StateFlow&lt;AppState&gt;</code> state holder
          observing Firebase Auth, <code className="font-mono text-xs">users/{'{uid}'}.isFaceEnrolled</code>,
          and deterministic <code className="font-mono text-xs">votes/{'${electionId}_${uid}'}</code> receipts.
        </p>

        <div className="mt-5 grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-md border border-slate-200 bg-slate-50 p-4 lg:col-span-5">
            <div>
              <p className="text-xs font-medium text-slate-700">1. Firebase Auth &amp; Role</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(['unauthenticated', 'voter', 'admin'] as AuthChoice[]).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => {
                      setAuthChoice(choice);
                      setViewingReceipt(false);
                      setReentryBlockedMessage(null);
                    }}
                    className={`rounded border px-2.5 py-1.5 text-xs font-medium capitalize ${
                      authChoice === choice
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {choice === 'unauthenticated' ? 'Signed Out' : choice}
                  </button>
                ))}
              </div>
            </div>

            {authChoice === 'voter' && (
              <div>
                <p className="text-xs font-medium text-slate-700">
                  2. Firestore <code className="font-mono">users/{'{uid}'}.isFaceEnrolled</code>
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIsFaceEnrolled(false)}
                    className={`rounded border px-3 py-1.5 text-xs font-medium ${
                      !isFaceEnrolled
                        ? 'border-amber-600 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    false (Needs Enrollment)
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFaceEnrolled(true)}
                    className={`rounded border px-3 py-1.5 text-xs font-medium ${
                      isFaceEnrolled
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    true (Enrolled)
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-md border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Resolved Launch Destination</p>
              <p className="mt-1 font-mono text-xs font-semibold text-blue-700">
                {resolvedRoute.state}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                → {resolvedRoute.screen}
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                route: {resolvedRoute.route}
              </p>
            </div>
          </div>

          {/* Atomic Transaction & Ballot Re-entry Lock Demo */}
          <div className="space-y-4 rounded-md border border-slate-200 bg-slate-50 p-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Atomic Ballot Transaction &amp; Receipt Sync
                </h3>
                <p className="text-xs text-slate-600">
                  Deterministic document <code className="font-mono">votes/elec_2026_usr_91</code>
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetDemoFlow}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Reset Vote State
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-slate-200 bg-white p-3.5">
                <p className="text-xs text-slate-500">Election Card State</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  2026 University Senate Election
                </p>
                <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                  Maya Lin voteCount: {candidateVotes}
                </p>
                <p className="mt-2 font-mono text-xs font-semibold">
                  {hasVotedInDemo ? (
                    <span className="text-emerald-700">STATUS: VOTED · RCPT-4E91-82AB</span>
                  ) : (
                    <span className="text-blue-700">STATUS: ELIGIBLE TO VOTE</span>
                  )}
                </p>
              </div>

              <div className="rounded-md border border-slate-200 bg-white p-3.5 flex flex-col justify-between">
                <div>
                  <p className="text-xs text-slate-500">Action Routing</p>
                  <p className="mt-1 text-xs text-slate-700">
                    {viewingReceipt
                      ? 'Backstack cleared past ballot; Back returns to Voter Dashboard.'
                      : hasVotedInDemo
                      ? 'Ballot route locked. Dashboard links directly to saved receipt.'
                      : 'Commits votes/{electionId}_{uid} + candidate increment atomically.'}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCastDemoVote}
                    className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium text-white ${
                      hasVotedInDemo
                        ? 'bg-slate-700 hover:bg-slate-800'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {hasVotedInDemo ? 'Attempt Ballot Re-entry' : 'Cast Atomic Vote'}
                  </button>
                  {hasVotedInDemo && (
                    <button
                      type="button"
                      onClick={() => {
                        setViewingReceipt(true);
                        setReentryBlockedMessage(null);
                      }}
                      className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      View Saved Receipt
                    </button>
                  )}
                </div>
              </div>
            </div>

            {reentryBlockedMessage && (
              <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>{reentryBlockedMessage}</span>
              </div>
            )}

            {viewingReceipt && (
              <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                <div>
                  <span className="font-semibold">Saved Receipt Open · RCPT-4E91-82AB</span>
                  <span className="ml-2 font-mono text-emerald-700">
                    doc: votes/elec_2026_usr_91
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingReceipt(false)}
                  className="font-medium underline"
                >
                  Back to Dashboard
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Firestore Rules Decision Evaluator */}
      <div className="rounded-md border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-slate-700" />
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Production <code className="font-mono">firestore.rules</code> Policy Evaluator
          </h3>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {RULE_MATRIX.map((rule) => {
            const selected = rule.id === selectedRule.id;
            return (
              <button
                key={rule.id}
                type="button"
                onClick={() => setSelectedRuleId(rule.id)}
                className={`rounded-md border p-3 text-left transition-colors ${
                  selected
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span>{rule.actor}</span>
                  <span
                    className={`font-semibold ${
                      selected
                        ? rule.allowed
                          ? 'text-emerald-300'
                          : 'text-red-300'
                        : rule.allowed
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }`}
                  >
                    {rule.allowed ? 'ALLOW' : 'DENY'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-medium">{rule.operation}</p>
              </button>
            );
          })}
        </div>

        <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-4 text-xs">
          <p className="font-mono text-slate-500">Path: {selectedRule.targetPath}</p>
          <p className="mt-1 font-mono font-semibold text-slate-900">{selectedRule.clause}</p>
        </div>
      </div>

      {/* Code Browser */}
      <div className="rounded-md border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div className="flex flex-wrap gap-1.5">
            {STEP9_FILES.map((file) => {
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
