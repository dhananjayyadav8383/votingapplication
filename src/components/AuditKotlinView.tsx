import { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { CLOUD_FUNCTION_CAST_BALLOT, KOTLIN_MODELS_CODE } from '../data/architectureData';

interface AuditSample {
  seq: number;
  action: 'ELECTION_STATE' | 'ENROLLED' | 'BALLOT_CAST' | 'VERIFY_FAIL';
  actorRole: 'ADMIN' | 'VOTER';
  actorHash: string;
  target: string;
  outcome: 'SUCCESS' | 'DENIED';
  prevHash: string;
  entryHash: string;
  timestamp: string;
}

const SAMPLE_AUDIT_LOGS: AuditSample[] = [
  {
    seq: 4824,
    action: 'BALLOT_CAST',
    actorRole: 'VOTER',
    actorHash: '3b17e8...a901',
    target: 'elections/elec_2026_student_senate',
    outcome: 'SUCCESS',
    prevHash: '4c10e8...772a',
    entryHash: '9f82d1...c40e',
    timestamp: '2026-11-27T08:34:12Z',
  },
  {
    seq: 4823,
    action: 'VERIFY_FAIL',
    actorRole: 'VOTER',
    actorHash: '8a01c4...22f9',
    target: 'elections/elec_2026_student_senate',
    outcome: 'DENIED',
    prevHash: '9a4d11...53c9',
    entryHash: '4c10e8...772a',
    timestamp: '2026-11-27T08:32:58Z',
  },
  {
    seq: 4822,
    action: 'BALLOT_CAST',
    actorRole: 'VOTER',
    actorHash: '71a9c0...19d4',
    target: 'elections/elec_2026_student_senate',
    outcome: 'SUCCESS',
    prevHash: '22f0a9...881b',
    entryHash: '9a4d11...53c9',
    timestamp: '2026-11-27T08:31:44Z',
  },
  {
    seq: 4821,
    action: 'ELECTION_STATE',
    actorRole: 'ADMIN',
    actorHash: '04b19d...2e11',
    target: 'elections/elec_2026_student_senate (DRAFT->ACTIVE)',
    outcome: 'SUCCESS',
    prevHash: 'e712bc...019f',
    entryHash: '22f0a9...881b',
    timestamp: '2026-11-27T08:00:00Z',
  },
  {
    seq: 4820,
    action: 'ENROLLED',
    actorRole: 'ADMIN',
    actorHash: '04b19d...2e11',
    target: 'face_templates/usr_9f82a1c4e7',
    outcome: 'SUCCESS',
    prevHash: '11d4a0...6b83',
    entryHash: 'e712bc...019f',
    timestamp: '2026-11-21T14:02:11Z',
  },
];

export function AuditKotlinView() {
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [codeTab, setCodeTab] = useState<'kotlin' | 'function'>('kotlin');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const filteredLogs = useMemo(() => {
    if (actionFilter === 'ALL') return SAMPLE_AUDIT_LOGS;
    return SAMPLE_AUDIT_LOGS.filter((l) => l.action === actionFilter);
  }, [actionFilter]);

  const activeSnippet = codeTab === 'kotlin' ? KOTLIN_MODELS_CODE : CLOUD_FUNCTION_CAST_BALLOT;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">
          Step 1 · Auditability & Kotlin Data Layer
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          Tamper-Evident Audit Logs & Kotlin Models
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Every administrative action, biometric failure, and ballot participation event is recorded
          in <code className="font-mono text-xs text-slate-800">audit_logs</code> as an append-only
          SHA-256 hash chain without ever logging candidate selections. Below are the verified
          Kotlin Firestore data classes ready for Step 2 implementation.
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Hash-Chained Audit Log Explorer
            </h2>
            <p className="text-xs text-slate-500">
              Each entry links to <code className="font-mono">prevEntryHash</code> to detect
              retroactive deletions or modifications.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
            {['ALL', 'BALLOT_CAST', 'VERIFY_FAIL', 'ELECTION_STATE', 'ENROLLED'].map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setActionFilter(filter)}
                className={`rounded px-2.5 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  actionFilter === filter
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="px-5 py-3">Seq</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Target Resource</th>
                <th className="px-4 py-3">Outcome</th>
                <th className="px-4 py-3">Hash Chain (prev → entry)</th>
                <th className="px-5 py-3 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.map((log) => (
                <tr key={log.seq} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-mono text-slate-700 tabular-nums">#{log.seq}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                    {log.actorRole} · {log.actorHash}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-700">{log.target}</td>
                  <td
                    className={`px-4 py-3 font-mono font-semibold whitespace-nowrap ${
                      log.outcome === 'SUCCESS' ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {log.outcome}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                    {log.prevHash} → {log.entryHash}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-slate-500 tabular-nums whitespace-nowrap">
                    {log.timestamp}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-950 text-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3">
          <div className="flex items-center gap-1 rounded-md bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setCodeTab('kotlin')}
              className={`rounded px-3 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                codeTab === 'kotlin'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              VotingModels.kt
            </button>
            <button
              type="button"
              onClick={() => setCodeTab('function')}
              className={`rounded px-3 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                codeTab === 'function'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              castBallot.ts (Cloud Function)
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {copiedCode ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Copied Code</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Code</span>
              </>
            )}
          </button>
        </div>

        <pre className="max-h-[480px] overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-200">
          {activeSnippet}
        </pre>
      </div>
    </div>
  );
}
