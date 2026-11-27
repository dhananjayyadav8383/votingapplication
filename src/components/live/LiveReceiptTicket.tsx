import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, ShieldCheck, Vote } from 'lucide-react';
import { motion } from 'motion/react';
import { ReceiptDto } from '../../lib/apiClient';

interface LiveReceiptTicketProps {
  receipt: ReceiptDto;
  onReturnDashboard: () => void;
}

export function LiveReceiptTicket({ receipt, onReturnDashboard }: LiveReceiptTicketProps) {
  const [copied, setCopied] = useState(false);
  const [showFullHash, setShowFullHash] = useState(false);

  // Deterministic 7x7 civic verification matrix derived from receipt code & verification hash
  const matrixCells = useMemo(() => {
    const seed = `${receipt.receiptCode}:${receipt.verificationHash}`;
    const cells: boolean[] = [];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 7; col++) {
        // Finder anchors at top-left, top-right, bottom-left
        const inTL = row < 2 && col < 2;
        const inTR = row < 2 && col >= 5;
        const inBL = row >= 5 && col < 2;
        if (inTL || inTR || inBL) {
          cells.push(true);
          continue;
        }
        const mirrorCol = col > 3 ? 6 - col : col;
        const charIdx = (row * 4 + mirrorCol) % seed.length;
        cells.push((seed.charCodeAt(charIdx) + row + mirrorCol) % 2 === 0);
      }
    }
    return cells;
  }, [receipt.receiptCode, receipt.verificationHash]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        `FaceVote Receipt ${receipt.receiptCode} (${receipt.electionTitle}) · Hash ${receipt.verificationHash}`
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const text = [
      'FACEVOTE OFFICIAL BALLOT RECEIPT',
      `Election: ${receipt.electionTitle}`,
      `Confirmation ID: ${receipt.receiptCode}`,
      `5-Minute Cast Window: ${receipt.castAtIso}`,
      `Verification Hash: ${receipt.verificationHash}`,
      'Note: Candidate selection is omitted to preserve ballot secrecy.',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `facevote-${receipt.receiptCode}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-xl"
    >
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {/* Top Ticket Header */}
        <div className="bg-slate-900 px-6 py-5 text-white flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              <span>Official Anonymized Ballot Receipt</span>
            </div>
            <h2 className="font-display text-lg font-semibold leading-snug">
              {receipt.electionTitle}
            </h2>
          </div>
          <Vote className="h-5 w-5 text-slate-300 shrink-0 mt-0.5" />
        </div>

        {/* Ticket Body + Verification Matrix */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-3 flex-1 min-w-0">
            <div>
              <p className="text-xs text-slate-500">Confirmation ID</p>
              <p className="mt-0.5 font-mono text-xl font-semibold text-slate-900 tracking-tight tabular-nums">
                {receipt.receiptCode}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 text-xs">
              <div>
                <p className="text-slate-500">5-Minute Cast Window</p>
                <p className="font-mono text-slate-800 tabular-nums">{receipt.castAtIso}</p>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-slate-500">Verification Hash (SHA-256)</p>
                  <button
                    type="button"
                    onClick={() => setShowFullHash((prev) => !prev)}
                    className="text-blue-700 font-medium hover:underline"
                  >
                    {showFullHash ? 'Shorten' : 'Inspect full'}
                  </button>
                </div>
                <p
                  className={`font-mono text-slate-800 ${
                    showFullHash ? 'break-all text-[11px]' : 'truncate'
                  }`}
                >
                  {receipt.verificationHash}
                </p>
              </div>
            </div>
          </div>

          <div className="shrink-0 flex flex-col items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 p-3">
            <div
              className="grid grid-cols-7 gap-0.5"
              aria-label="Deterministic receipt verification matrix"
            >
              {matrixCells.map((filled, idx) => (
                <div
                  key={idx}
                  className={`h-2.5 w-2.5 rounded-[1px] ${
                    filled ? 'bg-slate-900' : 'bg-slate-200'
                  }`}
                />
              ))}
            </div>
            <span className="font-mono text-[10px] text-slate-500 tabular-nums">
              {receipt.receiptCode}
            </span>
          </div>
        </div>

        {/* Perforated Ticket Divider */}
        <div className="relative flex items-center">
          <div className="-ml-2.5 h-5 w-5 rounded-full border border-slate-200 bg-slate-50 shrink-0" />
          <div className="flex-1 border-t border-dashed border-slate-300" />
          <div className="-mr-2.5 h-5 w-5 rounded-full border border-slate-200 bg-slate-50 shrink-0" />
        </div>

        {/* Secrecy Note & Actions */}
        <div className="p-6 space-y-4 bg-slate-50/70">
          <p className="text-xs text-slate-600 leading-relaxed">
            Candidate selection is intentionally omitted from this receipt and rounded to a 5-minute time window to protect ballot secrecy against coercion.
          </p>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Save Receipt (.txt)</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied Confirmation</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Confirmation</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onReturnDashboard}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to Voter Dashboard</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
}
