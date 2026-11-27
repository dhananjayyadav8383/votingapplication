import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Lock,
  ScanFace,
  Share2,
} from 'lucide-react';
import { CIVIC_COLOR_TOKENS, STEP7_ANDROID_FILES } from '../data/step7Data';

type ScannerPreviewState = 'DETECTING' | 'WARNING' | 'MATCHED' | 'MISMATCH';
type ShowcaseTab = 'scanner' | 'cards' | 'ticket';
type ElectionBadge = 'ACTIVE' | 'UPCOMING' | 'CLOSED';

const SCANNER_CONFIG: Record<
  ScannerPreviewState,
  { color: string; pill: string; subtitle: string }
> = {
  DETECTING: {
    color: '#2563EB',
    pill: 'Blink to verify',
    subtitle: 'Electric Indigo (#2563EB) · Active liveness prompt',
  },
  WARNING: {
    color: '#F59E0B',
    pill: 'Hold steady',
    subtitle: 'Amber (#F59E0B) · Aligning head pose & lighting',
  },
  MATCHED: {
    color: '#10B981',
    pill: 'Match: 94.2%',
    subtitle: 'Emerald (#10B981) · Cosine similarity verified',
  },
  MISMATCH: {
    color: '#EF4444',
    pill: 'Mismatch · Retry',
    subtitle: 'Crimson (#EF4444) · Vector below 0.78 threshold',
  },
};

const BALLOT_CANDIDATES = [
  { id: 'c1', name: 'Maya Lin', party: 'Academic Reform Coalition', bio: '24/7 lab access & open budgets' },
  { id: 'c2', name: 'Daniel Okafor', party: 'Civic Digital Alliance', bio: 'Transit access & senate transparency' },
];

export function Step7CivicUiOverhaulView() {
  const [showcaseTab, setShowcaseTab] = useState<ShowcaseTab>('scanner');
  const [scannerState, setScannerState] = useState<ScannerPreviewState>('MATCHED');
  const [badgeFilter, setBadgeFilter] = useState<ElectionBadge>('ACTIVE');
  const [secondsLeft, setSecondsLeft] = useState<number>(42_138);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('c1');
  const [hapticLog, setHapticLog] = useState<string>('TextHandleMove haptic fired for Maya Lin');
  const [receiptFeedback, setReceiptFeedback] = useState<string | null>(null);

  const [selectedFileId, setSelectedFileId] = useState<string>(STEP7_ANDROID_FILES[0].id);
  const [copiedFile, setCopiedFile] = useState<boolean>(false);

  useEffect(() => {
    if (badgeFilter === 'CLOSED') return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [badgeFilter]);

  const countdownFormatted = useMemo(() => {
    if (badgeFilter === 'CLOSED') return 'Polls closed';
    const h = Math.floor(secondsLeft / 3600);
    const m = Math.floor((secondsLeft % 3600) / 60);
    const s = secondsLeft % 60;
    return `${badgeFilter === 'ACTIVE' ? 'Closes' : 'Opens'} in ${h}h ${m}m ${s}s`;
  }, [secondsLeft, badgeFilter]);

  const qrCells = useMemo(() => {
    const seed = 'RCPT-4E91-82AB:9f41d2e8a7c0b319';
    const cells: boolean[] = [];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const isFinder = (r < 3 && c < 3) || (r < 3 && c >= 6) || (r >= 6 && c < 3);
        const code = seed.charCodeAt((r * 9 + c) % seed.length);
        cells.push(isFinder || (code + r * 7 + c * 13) % 2 === 0);
      }
    }
    return cells;
  }, []);

  const handleSelectCandidate = (id: string, name: string) => {
    setSelectedCandidateId(id);
    setHapticLog(`LocalHapticFeedback.TextHandleMove -> ${name}`);
  };

  const handleSaveReceipt = () => {
    const text = [
      'FaceVote Official Ballot Receipt',
      'Election: 2026 University Senate Election',
      'Confirmation ID: RCPT-4E91-82AB',
      'Verification Hash: 9f41d2e8a7c0b319e4a1c82b',
      'Timestamp: 2026-11-27T09:05:00Z',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'facevote-receipt-RCPT-4E91-82AB.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setReceiptFeedback('Saved receipt text file.');
    setTimeout(() => setReceiptFeedback(null), 2000);
  };

  const handleShareReceipt = async () => {
    try {
      await navigator.clipboard.writeText(
        'FaceVote Receipt RCPT-4E91-82AB · 2026 University Senate Election'
      );
      setReceiptFeedback('Copied share payload to clipboard (ACTION_SEND).');
      setTimeout(() => setReceiptFeedback(null), 2000);
    } catch {
      setReceiptFeedback('Triggered Android Intent.ACTION_SEND chooser.');
      setTimeout(() => setReceiptFeedback(null), 2000);
    }
  };

  const selectedFile =
    STEP7_ANDROID_FILES.find((f) => f.id === selectedFileId) ?? STEP7_ANDROID_FILES[0];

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
          Step 7 · Material 3 Civic-Tech Design System &amp; Micro-Interactions
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          Civic-Tech ColorScheme, Biometric Scanner &amp; Receipt Components
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Every Compose screen has been upgraded to the cohesive Civic-Tech palette (Deep Navy{' '}
          <code className="font-mono text-xs">#0F172A</code>, Electric Indigo{' '}
          <code className="font-mono text-xs">#2563EB</code>, Verified Emerald{' '}
          <code className="font-mono text-xs">#10B981</code>, Warning Amber{' '}
          <code className="font-mono text-xs">#F59E0B</code>, and Soft Slate{' '}
          <code className="font-mono text-xs">#F8FAFC</code>) powered by three reusable
          micro-interaction components.
        </p>
      </div>

      {/* Color Token Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {CIVIC_COLOR_TOKENS.map((token) => (
          <div
            key={token.hex}
            className="rounded-lg border border-slate-200 bg-white p-3 space-y-2"
          >
            <div
              className="h-9 w-full rounded-md border border-slate-200"
              style={{ backgroundColor: token.hex }}
            />
            <div>
              <p className="text-xs font-semibold text-slate-900 leading-tight">{token.name}</p>
              <p className="font-mono text-[11px] text-slate-600">{token.hex}</p>
              <p className="mt-0.5 text-[10px] text-slate-500 leading-snug">{token.role}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Interactive Component Showcase */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1 text-xs">
              {(
                [
                  { id: 'scanner', label: 'FaceScannerOverlay' },
                  { id: 'cards', label: 'Election & Candidate' },
                  { id: 'ticket', label: 'Receipt Ticket' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setShowcaseTab(tab.id)}
                  className={`rounded py-1.5 px-2 font-medium transition-colors truncate ${
                    showcaseTab === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {showcaseTab === 'scanner' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {(['DETECTING', 'WARNING', 'MATCHED', 'MISMATCH'] as ScannerPreviewState[]).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setScannerState(st)}
                      className={`rounded-md px-2.5 py-1.5 font-mono text-xs transition-colors ${
                        scannerState === st
                          ? 'bg-[#0F172A] text-white'
                          : 'border border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>

              <div className="mx-auto max-w-[340px] overflow-hidden rounded-2xl border-4 border-[#0F172A] bg-[#0F172A] shadow-sm">
                <div className="relative flex h-80 flex-col items-center justify-center bg-slate-900">
                  {/* Real-time floating status pill */}
                  <div className="absolute top-4 z-10 flex items-center gap-2 rounded-full bg-[#0F172A]/90 px-4 py-1.5 text-xs font-semibold text-white shadow-sm">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: SCANNER_CONFIG[scannerState].color }}
                    />
                    <span>{SCANNER_CONFIG[scannerState].pill}</span>
                  </div>

                  {/* Animated Corner Brackets + Pulsing Oval Cutout */}
                  <div className="relative mt-6 flex h-44 w-36 items-center justify-center">
                    {/* Corner brackets */}
                    <span
                      className="absolute -top-2 -left-2 h-5 w-5 rounded-tl-md border-t-3 border-l-3 transition-colors duration-200"
                      style={{ borderColor: SCANNER_CONFIG[scannerState].color }}
                    />
                    <span
                      className="absolute -top-2 -right-2 h-5 w-5 rounded-tr-md border-t-3 border-r-3 transition-colors duration-200"
                      style={{ borderColor: SCANNER_CONFIG[scannerState].color }}
                    />
                    <span
                      className="absolute -bottom-2 -left-2 h-5 w-5 rounded-bl-md border-b-3 border-l-3 transition-colors duration-200"
                      style={{ borderColor: SCANNER_CONFIG[scannerState].color }}
                    />
                    <span
                      className="absolute -bottom-2 -right-2 h-5 w-5 rounded-br-md border-b-3 border-r-3 transition-colors duration-200"
                      style={{ borderColor: SCANNER_CONFIG[scannerState].color }}
                    />

                    {/* Pulsing Ring */}
                    <div
                      className="flex h-40 w-32 items-center justify-center rounded-full border-3 transition-colors duration-200"
                      style={{
                        borderColor: SCANNER_CONFIG[scannerState].color,
                        boxShadow: `0 0 0 6px ${SCANNER_CONFIG[scannerState].color}22`,
                      }}
                    >
                      <ScanFace className="h-10 w-10 text-slate-300" />
                    </div>
                  </div>
                </div>
                <div className="bg-white px-4 py-3 text-center text-xs text-slate-600">
                  {SCANNER_CONFIG[scannerState].subtitle}
                </div>
              </div>
            </div>
          )}

          {showcaseTab === 'cards' && (
            <div className="space-y-4">
              <div className="flex items-center gap-1.5">
                {(['ACTIVE', 'UPCOMING', 'CLOSED'] as ElectionBadge[]).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBadgeFilter(b)}
                    className={`rounded-md px-2.5 py-1.5 font-mono text-xs transition-colors ${
                      badgeFilter === b
                        ? 'bg-[#0F172A] text-white'
                        : 'border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>

              <div className="mx-auto max-w-[350px] space-y-3 rounded-2xl border-4 border-[#0F172A] bg-[#F8FAFC] p-4 shadow-sm">
                {/* CivicElectionCard */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        badgeFilter === 'ACTIVE'
                          ? 'bg-[#D1FAE5] text-[#065F46]'
                          : badgeFilter === 'UPCOMING'
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {badgeFilter}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {countdownFormatted}
                    </span>
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      2026 University Senate Election
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Student Body President &amp; Faculty Council
                    </p>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between font-mono text-[11px] text-slate-600 tabular-nums">
                      <span>Turnout</span>
                      <span>348 / 500 (70%)</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full w-[70%] rounded-full bg-[#2563EB]" />
                    </div>
                  </div>
                </div>

                {/* TactileCandidateCards */}
                <div className="space-y-2">
                  {BALLOT_CANDIDATES.map((cand) => {
                    const selected = selectedCandidateId === cand.id;
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => handleSelectCandidate(cand.id, cand.name)}
                        className={`w-full rounded-xl border p-3.5 text-left transition-all duration-150 ${
                          selected
                            ? 'scale-[1.01] border-2 border-[#2563EB] bg-[#EFF6FF] shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs font-semibold text-[#0F172A]">{cand.name}</p>
                            <p className="text-[11px] font-medium text-[#2563EB]">
                              {cand.party}
                            </p>
                          </div>
                          <span
                            className={`h-4 w-4 rounded-full border-2 ${
                              selected
                                ? 'border-[#2563EB] bg-[#2563EB]'
                                : 'border-slate-300 bg-white'
                            }`}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-slate-600">{cand.bio}</p>
                      </button>
                    );
                  })}
                </div>

                <p className="font-mono text-[10px] text-slate-500">{hapticLog}</p>
              </div>
            </div>
          )}

          {showcaseTab === 'ticket' && (
            <div className="mx-auto max-w-[350px] rounded-2xl border-4 border-[#0F172A] bg-[#F8FAFC] p-4 shadow-sm">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="p-4 space-y-2">
                  <span className="inline-block rounded bg-[#D1FAE5] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#065F46]">
                    VERIFIED BALLOT RECEIPT
                  </span>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    2026 University Senate Election
                  </h3>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Cast at 2026-11-27T09:05:00Z
                  </p>
                </div>

                {/* Perforated Divider with Semicircular Cutouts */}
                <div className="relative flex h-6 items-center">
                  <div className="h-5 w-2.5 rounded-r-full border border-l-0 border-slate-200 bg-[#F8FAFC]" />
                  <div className="flex-1 border-t-2 border-dashed border-slate-200 mx-1" />
                  <div className="h-5 w-2.5 rounded-l-full border border-r-0 border-slate-200 bg-[#F8FAFC]" />
                </div>

                <div className="p-4 space-y-3.5">
                  <div className="flex items-center gap-3.5">
                    <div className="grid grid-cols-9 gap-0.5 rounded border border-slate-200 bg-white p-1.5 shrink-0">
                      {qrCells.map((filled, idx) => (
                        <span
                          key={idx}
                          className={`h-1.5 w-1.5 ${
                            filled ? 'bg-[#0F172A]' : 'bg-transparent'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] text-slate-500">Confirmation ID</p>
                      <p className="font-mono text-base font-bold text-[#2563EB]">
                        RCPT-4E91-82AB
                      </p>
                      <p className="font-mono text-[10px] text-slate-500 truncate">
                        Hash: 9f41d2e8a7c0b319...
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                    <Lock className="h-3.5 w-3.5 text-[#10B981] shrink-0" />
                    <span>Secret ballot: candidate choice omitted from receipt.</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleSaveReceipt}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-300 bg-white py-2 text-xs font-medium text-[#0F172A] hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShareReceipt}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0F172A] py-2 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Share</span>
                    </button>
                  </div>

                  {receiptFeedback && (
                    <p className="text-center font-mono text-[11px] text-[#065F46]">
                      {receiptFeedback}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Step 7 Kotlin Source Files */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-700 mb-2.5">
              Step 7 Civic-Tech Compose Files ({STEP7_ANDROID_FILES.length} modules)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {STEP7_ANDROID_FILES.map((file) => {
                const active = file.id === selectedFile.id;
                const shortName = file.path.split('/').pop();
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setSelectedFileId(file.id)}
                    className={`rounded-md px-2.5 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#0F172A] text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {shortName}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="font-mono text-xs font-medium text-[#2563EB]">{selectedFile.path}</p>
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
            <pre className="max-h-[480px] overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-200">
              {selectedFile.code}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
