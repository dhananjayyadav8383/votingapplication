import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { FIRESTORE_RULES_CODE } from '../data/architectureData';

type LifecycleState = 'DRAFT' | 'ACTIVE' | 'CLOSED';

interface StateRuleDetail {
  state: LifecycleState;
  nextAllowed: string;
  candidateEdits: string;
  voterVisibility: string;
  ballotSubmission: string;
  tallyVisibility: string;
}

const LIFECYCLE_DETAILS: Record<LifecycleState, StateRuleDetail> = {
  DRAFT: {
    state: 'DRAFT',
    nextAllowed: 'ACTIVE (Admin only, requires >= 2 candidates & startAt < endAt)',
    candidateEdits: 'Allowed for Admins only (add, edit, reorder, remove)',
    voterVisibility: 'Hidden from Voter queries via Firestore Security Rules',
    ballotSubmission: 'Blocked by Cloud Function and Security Rules',
    tallyVisibility: 'Locked at 0 votes',
  },
  ACTIVE: {
    state: 'ACTIVE',
    nextAllowed: 'CLOSED (Admin only, forward-only — cannot revert to DRAFT)',
    candidateEdits: 'Frozen — candidate list & names immutable once voting opens',
    voterVisibility: 'Visible to eligible, biometrically verified Voters',
    ballotSubmission: 'Allowed (1 ballot per UID via atomic voter_receipts lock)',
    tallyVisibility: 'Admin sees turnout count; individual ballots remain sealed',
  },
  CLOSED: {
    state: 'CLOSED',
    nextAllowed: 'Terminal state (no further state transitions permitted)',
    candidateEdits: 'Permanently frozen for historical auditability',
    voterVisibility: 'Visible in read-only results archive',
    ballotSubmission: 'Permanently rejected (failed-precondition)',
    tallyVisibility: 'Final verified candidate voteCounts published',
  },
};

export function RolesRulesView() {
  const [activeState, setActiveState] = useState<LifecycleState>('DRAFT');
  const [copiedRules, setCopiedRules] = useState<boolean>(false);

  const detail = LIFECYCLE_DETAILS[activeState];

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(FIRESTORE_RULES_CODE);
      setCopiedRules(true);
      setTimeout(() => setCopiedRules(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">
          Step 1 · RBAC, Lifecycle State Machine & Security Rules
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          Roles, Election Lifecycle & Firestore Rules
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Authorization uses signed Firebase Auth custom claims (
          <code className="font-mono text-xs text-slate-800">request.auth.token.role</code>) paired
          with a strict forward-only election state machine (<span className="font-mono text-xs">DRAFT → ACTIVE → CLOSED</span>).
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Role Capability Matrix (Voter vs. Admin / Election Officer)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="px-6 py-3">Resource / Operation</th>
                <th className="px-6 py-3">Voter (role = VOTER)</th>
                <th className="px-6 py-3">Admin / Election Officer (role = ADMIN)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-6 py-3 font-medium text-slate-900">users/&#123;uid&#125;</td>
                <td className="px-6 py-3 text-slate-600">
                  Read own profile; update <code className="font-mono">fullName</code> only
                </td>
                <td className="px-6 py-3 text-slate-700">
                  Read all voter statuses; approve enrollment &amp; set <code className="font-mono">isEligible</code>
                </td>
              </tr>
              <tr>
                <td className="px-6 py-3 font-medium text-slate-900">face_templates/&#123;uid&#125;</td>
                <td className="px-6 py-3 text-slate-600">
                  Read own encrypted template during verification; write via Cloud Function only
                </td>
                <td className="px-6 py-3 text-slate-700">
                  No direct client read of embeddings; can trigger revocation flag
                </td>
              </tr>
              <tr>
                <td className="px-6 py-3 font-medium text-slate-900">elections &amp; candidates</td>
                <td className="px-6 py-3 text-slate-600">
                  Read <code className="font-mono">ACTIVE</code> and <code className="font-mono">CLOSED</code> elections only
                </td>
                <td className="px-6 py-3 text-slate-700">
                  Create <code className="font-mono">DRAFT</code>, edit candidates in <code className="font-mono">DRAFT</code>, advance lifecycle
                </td>
              </tr>
              <tr>
                <td className="px-6 py-3 font-medium text-slate-900">voter_receipts &amp; votes</td>
                <td className="px-6 py-3 text-slate-600">
                  Read own receipt; cast 1 ballot via <code className="font-mono">castBallot</code> Cloud Function
                </td>
                <td className="px-6 py-3 text-slate-700">
                  Read turnout receipts; read anonymous votes only after <code className="font-mono">CLOSED</code>
                </td>
              </tr>
              <tr>
                <td className="px-6 py-3 font-medium text-slate-900">audit_logs</td>
                <td className="px-6 py-3 text-slate-600">No read or write access</td>
                <td className="px-6 py-3 text-slate-700">
                  Read-only access; writes strictly reserved for Admin SDK functions
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Election Lifecycle State Guards
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Select a lifecycle state to inspect Firestore Rules and Cloud Function invariants.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['DRAFT', 'ACTIVE', 'CLOSED'] as LifecycleState[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setActiveState(st)}
                className={`rounded px-3 py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeState === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-500">Allowed Transition</p>
            <p className="mt-1 text-sm font-medium text-slate-900">{detail.nextAllowed}</p>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-500">Candidate Mutations</p>
            <p className="mt-1 text-sm font-medium text-slate-900">{detail.candidateEdits}</p>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-500">Voter Visibility</p>
            <p className="mt-1 text-sm font-medium text-slate-900">{detail.voterVisibility}</p>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-500">Ballot Submission &amp; Tally</p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {detail.ballotSubmission} · {detail.tallyVisibility}
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-950 text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <p className="font-mono text-xs text-slate-300">firestore.rules</p>
          <button
            type="button"
            onClick={handleCopyRules}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {copiedRules ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Copied Rules</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Rules</span>
              </>
            )}
          </button>
        </div>
        <pre className="max-h-[480px] overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-200">
          {FIRESTORE_RULES_CODE}
        </pre>
      </div>
    </div>
  );
}
