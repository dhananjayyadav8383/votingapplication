import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanFace,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AppUser,
  AuditLogDto,
  CandidateDto,
  ElectionDto,
  faceVoteApi,
  getStoredToken,
  ReceiptDto,
  setStoredToken,
} from '../../lib/apiClient';
import { LiveCameraScanner } from './LiveCameraScanner';
import { LiveReceiptTicket } from './LiveReceiptTicket';

type ActiveScreen =
  | 'auth'
  | 'enroll'
  | 'voter_home'
  | 'verify_gate'
  | 'ballot'
  | 'receipt'
  | 'admin';

type VoterFilter = 'ALL' | 'ACTIVE' | 'VOTED' | 'CLOSED';
type AuditFilter = 'ALL' | 'SUCCESS' | 'DENIED';

const PROTOCOL_STAGES = [
  {
    step: '01',
    title: 'Role-Verified Session',
    summary:
      'Signed Bearer tokens isolate Voter and Election Officer permissions immediately on login, routing unenrolled voters directly to biometric registration.',
    guarantee: 'Password hashes use per-user 16-byte salts with scrypt key derivation.',
  },
  {
    step: '02',
    title: '3-Frame Face Enrollment',
    summary:
      'Captures three high-quality front-camera frames, averages them into a single 128-D L2-normalized embedding, and stores only AES-256-GCM ciphertext.',
    guarantee: 'Zero raw face photographs are saved on the server or database.',
  },
  {
    step: '03',
    title: 'Blink Liveness & Cosine Match',
    summary:
      'Requires a live eye-blink sequence before computing cosine similarity against your decrypted template and issuing a short-lived ballot unlock token.',
    guarantee: 'Adjustable 0.70–0.95 calibration threshold via the Biometric Debug HUD.',
  },
  {
    step: '04',
    title: 'Atomic Ballot & Receipt',
    summary:
      'Deterministic vote keys prevent double voting under concurrent requests while returning an anonymized ticket receipt with a 5-minute time bucket.',
    guarantee: 'Candidate choice is excluded from receipts and tamper-evident audit logs.',
  },
];

function formatCountdown(endAtIso: string, nowMs: number): string {
  const diff = Math.max(0, new Date(endAtIso).getTime() - nowMs);
  if (diff === 0) return 'Ended';
  const totalSec = Math.floor(diff / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LiveVotingApp() {
  const [booting, setBooting] = useState<boolean>(true);
  const [user, setUser] = useState<AppUser | null>(null);
  const [screen, setScreen] = useState<ActiveScreen>('auth');
  const [elections, setElections] = useState<ElectionDto[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Auth Form State
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [voterId, setVoterId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [selectedProtocolIdx, setSelectedProtocolIdx] = useState<number>(0);

  // Voter Dashboard Filter & Preview State
  const [voterFilter, setVoterFilter] = useState<VoterFilter>('ALL');
  const [voterSearch, setVoterSearch] = useState<string>('');
  const [expandedPreviewIds, setExpandedPreviewIds] = useState<Record<string, boolean>>({});

  // Voting & Receipt State
  const [activeElectionId, setActiveElectionId] = useState<string | null>(null);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [submittingVote, setSubmittingVote] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<ReceiptDto | null>(null);
  const [flowError, setFlowError] = useState<string | null>(null);

  // Demo & Diagnostics Drawer State
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [isDebugHudEnabled, setIsDebugHudEnabled] = useState(true);
  const [similarityThreshold, setSimilarityThreshold] = useState(0.78);
  const [lastSimilarityScore, setLastSimilarityScore] = useState<number | null>(null);
  const [diagStatus, setDiagStatus] = useState<string | null>(null);

  // Admin Create / Candidate / Audit State
  const [selectedAdminElectionId, setSelectedAdminElectionId] = useState<string | null>(null);
  const [newElectionTitle, setNewElectionTitle] = useState('');
  const [newElectionDesc, setNewElectionDesc] = useState('');
  const [editingCandidateId, setEditingCandidateId] = useState<string | null>(null);
  const [candName, setCandName] = useState('');
  const [candParty, setCandParty] = useState('');
  const [candBio, setCandBio] = useState('');
  const [adminStatus, setAdminStatus] = useState<string | null>(null);
  const [autoRefreshAdmin, setAutoRefreshAdmin] = useState<boolean>(false);
  const [auditFilter, setAuditFilter] = useState<AuditFilter>('ALL');
  const [auditSearch, setAuditSearch] = useState<string>('');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const syncElectionsAndAudit = useCallback(async (currentUser: AppUser) => {
    const res = await faceVoteApi.getElections();
    setElections(res.elections);
    setSelectedAdminElectionId((prev) => prev ?? res.elections[0]?.electionId ?? null);
    if (currentUser.role === 'ADMIN') {
      const logRes = await faceVoteApi.getAuditLogs();
      setAuditLogs(logRes.logs);
    }
  }, []);

  const routeForUser = useCallback((u: AppUser): ActiveScreen => {
    if (u.role === 'ADMIN') return 'admin';
    if (!u.isFaceEnrolled) return 'enroll';
    return 'voter_home';
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    async function restore() {
      if (!getStoredToken()) {
        setBooting(false);
        return;
      }
      try {
        const { user: sessionUser } = await faceVoteApi.getSession();
        setUser(sessionUser);
        setScreen(routeForUser(sessionUser));
        await syncElectionsAndAudit(sessionUser);
      } catch {
        setStoredToken(null);
      } finally {
        setBooting(false);
      }
    }
    restore();
  }, [routeForUser, syncElectionsAndAudit]);

  useEffect(() => {
    if (!user || user.role !== 'ADMIN' || screen !== 'admin' || !autoRefreshAdmin) return;
    const id = window.setInterval(() => {
      syncElectionsAndAudit(user).catch(() => {});
    }, 4000);
    return () => window.clearInterval(id);
  }, [user, screen, autoRefreshAdmin, syncElectionsAndAudit]);

  const performLogin = async (loginEmail: string, loginPassword: string) => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await faceVoteApi.login(loginEmail, loginPassword);
      setStoredToken(res.token);
      setUser(res.user);
      setScreen(routeForUser(res.user));
      await syncElectionsAndAudit(res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (authMode === 'login') {
      await performLogin(email, password);
      return;
    }
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await faceVoteApi.register({ fullName, voterId, email, password });
      setStoredToken(res.token);
      setUser(res.user);
      setScreen(routeForUser(res.user));
      await syncElectionsAndAudit(res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = () => {
    setStoredToken(null);
    setUser(null);
    setElections([]);
    setAuditLogs([]);
    setActiveReceipt(null);
    setVerificationToken(null);
    setDiagnosticsOpen(false);
    setScreen('auth');
  };

  const handleEnrollmentComplete = useCallback(
    async (averagedEmbedding128: number[]) => {
      const res = await faceVoteApi.enrollFace(averagedEmbedding128, 3);
      setUser(res.user);
      setScreen('voter_home');
      await syncElectionsAndAudit(res.user);
      setDiagStatus(`Enrolled encrypted 128-D template (${res.templateHash.slice(0, 12)}…)`);
    },
    [syncElectionsAndAudit]
  );

  const handleVerificationSample = useCallback(
    async (embedding128: number[]): Promise<boolean> => {
      if (!activeElectionId) return false;
      setFlowError(null);
      const res = await faceVoteApi.verifyFace(activeElectionId, embedding128, similarityThreshold);
      setLastSimilarityScore(res.similarityScore);
      if (res.matched && res.verificationToken) {
        setVerificationToken(res.verificationToken);
        setSelectedCandidateId(null);
        setScreen('ballot');
        return true;
      }
      setFlowError(
        `Face mismatch: similarity ${res.similarityScore.toFixed(3)} < ${res.threshold.toFixed(2)}. Adjust lighting or calibrate threshold.`
      );
      return false;
    },
    [activeElectionId, similarityThreshold]
  );

  const handleCastVote = async () => {
    if (!activeElectionId || !selectedCandidateId || !verificationToken || !user) return;
    setFlowError(null);
    setSubmittingVote(true);
    try {
      const { receipt } = await faceVoteApi.castVote(
        activeElectionId,
        selectedCandidateId,
        verificationToken
      );
      setConfirmDialogOpen(false);
      setVerificationToken(null);
      setActiveReceipt(receipt);
      setScreen('receipt');
      await syncElectionsAndAudit(user);
    } catch (err) {
      setConfirmDialogOpen(false);
      setFlowError(err instanceof Error ? err.message : 'Ballot submission failed.');
    } finally {
      setSubmittingVote(false);
    }
  };

  const handleResetMyVote = async () => {
    if (!user) return;
    try {
      const { cleared } = await faceVoteApi.resetMyVote();
      await syncElectionsAndAudit(user);
      setActiveReceipt(null);
      setDiagStatus(`Reset complete (${cleared} vote record cleared).`);
    } catch (err) {
      setDiagStatus(err instanceof Error ? err.message : 'Reset failed.');
    }
  };

  const handleResetMyFace = async () => {
    try {
      const { user: updated } = await faceVoteApi.resetMyFace();
      setUser(updated);
      setDiagnosticsOpen(false);
      setScreen('enroll');
      setDiagStatus('Face template marked RESET_PENDING. Capture 3 frames to re-enroll.');
    } catch (err) {
      setDiagStatus(err instanceof Error ? err.message : 'Face reset failed.');
    }
  };

  const startEditCandidate = (cand: CandidateDto) => {
    setEditingCandidateId(cand.candidateId);
    setCandName(cand.name);
    setCandParty(cand.partyOrSymbol);
    setCandBio(cand.manifestoBio);
  };

  const resetCandidateForm = () => {
    setEditingCandidateId(null);
    setCandName('');
    setCandParty('');
    setCandBio('');
  };

  const filteredElections = useMemo(() => {
    const q = voterSearch.trim().toLowerCase();
    return elections.filter((elec) => {
      if (voterFilter === 'ACTIVE' && elec.status !== 'ACTIVE') return false;
      if (voterFilter === 'VOTED' && !elec.hasVoted) return false;
      if (voterFilter === 'CLOSED' && elec.status !== 'CLOSED') return false;
      if (!q) return true;
      return (
        elec.title.toLowerCase().includes(q) ||
        elec.description.toLowerCase().includes(q) ||
        elec.candidates.some(
          (c) =>
            c.name.toLowerCase().includes(q) || c.partyOrSymbol.toLowerCase().includes(q)
        )
      );
    });
  }, [elections, voterFilter, voterSearch]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (auditFilter !== 'ALL' && log.outcome !== auditFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.detail.toLowerCase().includes(q) ||
        log.targetResource.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditFilter, auditSearch]);

  const activeElection = elections.find((e) => e.electionId === activeElectionId) ?? null;
  const adminElection =
    elections.find((e) => e.electionId === selectedAdminElectionId) ?? elections[0] ?? null;

  const passwordRules = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    digit: /\d/.test(password),
  };

  if (booting) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 space-y-4">
        <div className="h-5 w-48 rounded bg-slate-200" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-36 rounded-md bg-slate-100" />
          <div className="h-36 rounded-md bg-slate-100" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Signed-in Session Strip + Voter Stepper */}
      {user && (
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="font-semibold text-slate-900 text-sm">{user.fullName}</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-slate-600">{user.email}</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="font-mono font-semibold text-blue-700">{user.role}</span>
              {user.role === 'VOTER' && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={`font-medium ${
                      user.isFaceEnrolled ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {user.isFaceEnrolled ? 'Face Template Enrolled' : 'Enrollment Pending'}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDiagnosticsOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  diagnosticsOpen
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Demo &amp; Diagnostics</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {user.role === 'VOTER' && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-xs">
              {[
                { label: '01. Account Signed In', done: true, active: false },
                {
                  label: '02. Face Enrolled',
                  done: user.isFaceEnrolled,
                  active: screen === 'enroll',
                },
                {
                  label: '03. Blink Liveness Gate',
                  done: Boolean(verificationToken) || screen === 'ballot' || screen === 'receipt',
                  active: screen === 'verify_gate',
                },
                {
                  label: '04. Ballot & Receipt',
                  done: screen === 'receipt' || elections.some((e) => e.hasVoted),
                  active: screen === 'ballot' || screen === 'receipt',
                },
              ].map((step, idx) => (
                <div key={step.label} className="flex items-center gap-2">
                  {idx > 0 && (
                    <ArrowRight className="h-3 w-3 text-slate-300 shrink-0" aria-hidden="true" />
                  )}
                  <span
                    className={`font-medium ${
                      step.active
                        ? 'text-blue-700 underline underline-offset-4'
                        : step.done
                        ? 'text-emerald-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Toggleable Demo & Diagnostics Drawer */}
      <AnimatePresence>
        {user && diagnosticsOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Demo &amp; Biometric Calibration Drawer
                </h3>
                <p className="text-xs text-slate-600">
                  Calibrate lighting threshold live or reset your demo vote and face template in one click.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDiagnosticsOpen(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-800">Biometric Debug HUD</p>
                  <p className="text-[11px] text-slate-500">Live cosine, pose &amp; blink overlay</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDebugHudEnabled((p) => !p)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isDebugHudEnabled
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-300 text-slate-700'
                  }`}
                >
                  {isDebugHudEnabled ? 'Visible' : 'Hidden'}
                </button>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span className="font-semibold text-slate-800">Cosine Threshold</span>
                  <span className="text-blue-700 font-semibold">
                    {similarityThreshold.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={0.95}
                  step={0.01}
                  value={similarityThreshold}
                  onChange={(e) => setSimilarityThreshold(parseFloat(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetMyVote}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Vote</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetMyFace}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  <ScanFace className="h-3.5 w-3.5" />
                  <span>Re-enroll Face</span>
                </button>
              </div>
            </div>

            {diagStatus && <p className="font-mono text-xs text-blue-700">{diagStatus}</p>}
          </motion.div>
        )}
      </AnimatePresence>

      {/* SCREEN: AUTH (2-Column Interactive Civic Workspace) */}
      {screen === 'auth' && (
        <div className="grid gap-6 lg:grid-cols-12 items-stretch">
          {/* Left: Interactive Verification Protocol & 1-Click Demo Launch */}
          <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-medium text-blue-700">
                Biometric Civic Voting · AES-256-GCM &amp; Liveness Gate
              </p>
              <h1
                className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
                style={{ textWrap: 'balance' }}
              >
                Verify identity at the ballot box without storing face photos
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                Explore each cryptographic checkpoint below, or launch straight into the live Voter or Election Officer workflow using the verified demo accounts.
              </p>
            </div>

            {/* Interactive 4-Step Protocol Selector */}
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PROTOCOL_STAGES.map((stage, idx) => {
                  const active = idx === selectedProtocolIdx;
                  return (
                    <button
                      key={stage.step}
                      type="button"
                      onClick={() => setSelectedProtocolIdx(idx)}
                      className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`block font-mono text-[11px] ${
                          active ? 'text-blue-300' : 'text-slate-400'
                        }`}
                      >
                        {stage.step}
                      </span>
                      <span className="mt-0.5 block text-xs font-semibold truncate">
                        {stage.title}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <p className="text-sm font-semibold text-slate-900">
                  {PROTOCOL_STAGES[selectedProtocolIdx].step}.{' '}
                  {PROTOCOL_STAGES[selectedProtocolIdx].title}
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {PROTOCOL_STAGES[selectedProtocolIdx].summary}
                </p>
                <p className="pt-1 font-mono text-[11px] text-blue-700">
                  Guarantee: {PROTOCOL_STAGES[selectedProtocolIdx].guarantee}
                </p>
              </div>
            </div>

            {/* One-Click Interactive Demo Launchers */}
            <div className="border-t border-slate-200 pt-5 space-y-2.5">
              <p className="text-xs font-semibold text-slate-800">
                Instant Demo Access (No Setup Required)
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => performLogin('voter@facevote.edu', 'Voter@2026')}
                  className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <ScanFace className="h-3.5 w-3.5" />
                  <span>Launch as Demo Voter</span>
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => performLogin('admin@facevote.edu', 'Admin@2026')}
                  className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Launch as Election Officer</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Sign In / Registration Form */}
          <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 sm:p-7 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              {/* Segmented Mode Control */}
              <div className="grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError(null);
                  }}
                  className={`rounded px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    authMode === 'login'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError(null);
                  }}
                  className={`rounded px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    authMode === 'register'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Register Voter
                </button>
              </div>

              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  {authMode === 'login' ? 'Account Sign In' : 'Create Voter Account'}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  {authMode === 'login'
                    ? 'Enter your voter or election officer credentials.'
                    : 'Register a new voter identity before enrolling your 3-frame face template.'}
                </p>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                {authMode === 'register' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Full Legal Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Maya Lin"
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Voter / Student ID
                      </label>
                      <input
                        type="text"
                        required
                        value={voterId}
                        onChange={(e) => setVoterId(e.target.value)}
                        placeholder="STU-2026-8812"
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voter@facevote.edu"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">Password</label>
                  <div className="relative mt-1">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 pr-10 text-sm focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {authMode === 'register' && (
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                      <span className={passwordRules.length ? 'text-emerald-700' : 'text-slate-500'}>
                        {passwordRules.length ? '✓' : '○'} 8+ chars
                      </span>
                      <span className={passwordRules.upper ? 'text-emerald-700' : 'text-slate-500'}>
                        {passwordRules.upper ? '✓' : '○'} 1 uppercase
                      </span>
                      <span className={passwordRules.digit ? 'text-emerald-700' : 'text-slate-500'}>
                        {passwordRules.digit ? '✓' : '○'} 1 digit
                      </span>
                    </div>
                  )}
                </div>

                {authError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  {authMode === 'register' && <UserPlus className="h-4 w-4" />}
                  <span>
                    {authBusy
                      ? 'Authenticating…'
                      : authMode === 'login'
                      ? 'Sign In'
                      : 'Create Voter Account'}
                  </span>
                </button>
              </form>
            </div>

            <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-[11px] text-slate-500">
              <span>Demo Voter: voter@facevote.edu / Voter@2026</span>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setEmail('voter@facevote.edu');
                  setPassword('Voter@2026');
                }}
                className="font-medium text-blue-700 hover:underline whitespace-nowrap"
              >
                Fill form
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCREEN: FACE ENROLLMENT (3-Frame Averaged Master Template) */}
      {screen === 'enroll' && user && (
        <div className="mx-auto max-w-3xl rounded-lg border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Face Template Enrollment (3-Frame Averaging)
              </h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed max-w-2xl">
                Center your face inside the oval guide with balanced front lighting. FaceVote samples 3 crisp frames, averages them into one 128-D L2-normalized vector, and encrypts it with AES-256-GCM.
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500">Write-Once Biometric Lock</span>
          </div>

          <LiveCameraScanner
            mode="enroll"
            isDebugHudEnabled={false}
            similarityThreshold={similarityThreshold}
            lastSimilarityScore={null}
            onThresholdChange={setSimilarityThreshold}
            onToggleDebugHud={setIsDebugHudEnabled}
            onEnrollmentComplete={handleEnrollmentComplete}
            onVerificationSample={async () => false}
            onCancel={() => {
              if (user.isFaceEnrolled) setScreen('voter_home');
              else handleSignOut();
            }}
          />
        </div>
      )}

      {/* SCREEN: VOTER DASHBOARD */}
      {screen === 'voter_home' && user && (
        <div className="space-y-5">
          {/* 3-Column Summary Strip (Single-Elevation Hairline) */}
          <div className="grid gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-3">
            <div className="bg-white px-5 py-4">
              <p className="text-xs text-slate-500">Active Polls Open</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {elections.filter((e) => e.status === 'ACTIVE').length}
              </p>
            </div>
            <div className="bg-white px-5 py-4">
              <p className="text-xs text-slate-500">Ballots Cast by You</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {elections.filter((e) => e.hasVoted).length}
              </p>
            </div>
            <div className="bg-white px-5 py-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500">Biometric Template</p>
                <p className="mt-1 text-sm font-semibold text-emerald-700">
                  AES-256-GCM Verified (v{user.faceTemplateVersion})
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetMyFace}
                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Re-enroll
              </button>
            </div>
          </div>

          {/* Filter Tabs & Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1">
              {(
                [
                  { id: 'ALL', label: `All (${elections.length})` },
                  {
                    id: 'ACTIVE',
                    label: `Active (${elections.filter((e) => e.status === 'ACTIVE').length})`,
                  },
                  {
                    id: 'VOTED',
                    label: `Voted (${elections.filter((e) => e.hasVoted).length})`,
                  },
                  {
                    id: 'CLOSED',
                    label: `Closed (${elections.filter((e) => e.status === 'CLOSED').length})`,
                  },
                ] as { id: VoterFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setVoterFilter(tab.id)}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    voterFilter === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={voterSearch}
                onChange={(e) => setVoterSearch(e.target.value)}
                placeholder="Search elections or candidates…"
                className="w-full rounded-md border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {diagStatus && (
            <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-900">
              {diagStatus}
            </div>
          )}

          {filteredElections.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-10 text-center space-y-3">
              <p className="text-sm font-medium text-slate-800">
                No elections match the current filter or search query.
              </p>
              <button
                type="button"
                onClick={() => {
                  setVoterFilter('ALL');
                  setVoterSearch('');
                }}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredElections.map((elec) => {
                const pct =
                  elec.eligibleVoterCount > 0
                    ? Math.min(100, Math.round((elec.totalVotes / elec.eligibleVoterCount) * 100))
                    : 0;
                const previewOpen = Boolean(expandedPreviewIds[elec.electionId]);

                return (
                  <div
                    key={elec.electionId}
                    className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      {/* Clean unboxed metadata header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span
                          className={`font-mono font-semibold ${
                            elec.status === 'ACTIVE'
                              ? 'text-emerald-700'
                              : elec.status === 'CLOSED'
                              ? 'text-slate-600'
                              : 'text-amber-700'
                          }`}
                        >
                          {elec.status}
                          {elec.hasVoted ? ' · Voted' : ''}
                        </span>
                        <div className="flex items-center gap-3 font-mono text-slate-500 tabular-nums">
                          {elec.status === 'ACTIVE' && (
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <Clock className="h-3 w-3" />
                              {formatCountdown(elec.endAt, nowMs)}
                            </span>
                          )}
                          <span>
                            {elec.totalVotes}/{elec.eligibleVoterCount} ({pct}%)
                          </span>
                        </div>
                      </div>

                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900">
                          {elec.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                          {elec.description}
                        </p>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded bg-slate-100">
                        <div
                          className="h-full bg-blue-600 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {/* Interactive Candidate Preview Drawer */}
                      {elec.status !== 'CLOSED' && elec.candidates.length > 0 && (
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPreviewIds((prev) => ({
                                ...prev,
                                [elec.electionId]: !prev[elec.electionId],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            {previewOpen ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {previewOpen
                                ? 'Hide candidate slate'
                                : `Preview candidate slate (${elec.candidates.length})`}
                            </span>
                          </button>

                          {previewOpen && (
                            <div className="mt-2.5 divide-y divide-slate-100 border-t border-slate-100">
                              {elec.candidates.map((cand, idx) => (
                                <div key={cand.candidateId} className="py-2 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-medium text-slate-900">
                                      0{idx + 1}. {cand.name}
                                    </span>
                                    <span className="font-mono text-[11px] text-blue-700">
                                      {cand.partyOrSymbol}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-slate-500">
                                    {cand.manifestoBio}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {elec.status === 'CLOSED' ? (
                      <div className="space-y-2 border-t border-slate-100 pt-3">
                        <p className="text-xs font-semibold text-slate-800">
                          Official Certified Results
                        </p>
                        {elec.candidates.map((cand) => {
                          const share =
                            elec.totalVotes > 0
                              ? Math.round((cand.voteCount / elec.totalVotes) * 100)
                              : 0;
                          return (
                            <div key={cand.candidateId} className="space-y-1 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="text-slate-700">{cand.name}</span>
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {cand.voteCount} ({share}%)
                                </span>
                              </div>
                              <div className="h-1 w-full rounded bg-slate-100 overflow-hidden">
                                <div
                                  className="h-full bg-slate-800"
                                  style={{ width: `${share}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : elec.hasVoted && elec.receipt ? (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveReceipt(elec.receipt);
                          setScreen('receipt');
                        }}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>View Saved Receipt ({elec.receipt.receiptCode})</span>
                      </button>
                    ) : elec.status === 'ACTIVE' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveElectionId(elec.electionId);
                          setFlowError(null);
                          setLastSimilarityScore(null);
                          setScreen('verify_gate');
                        }}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
                      >
                        <ScanFace className="h-4 w-4" />
                        <span>Verify Face &amp; Unlock Ballot</span>
                      </button>
                    ) : (
                      <div className="rounded-md bg-slate-100 px-3 py-2 text-center text-xs text-slate-500">
                        Draft election — polls not open yet
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SCREEN: LIVE FACE VERIFICATION GATE */}
      {screen === 'verify_gate' && activeElection && (
        <div className="mx-auto max-w-3xl rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Biometric Verification Gate
              </h2>
              <p className="text-xs text-slate-600">
                Blink naturally to confirm liveness before unlocking your ballot for{' '}
                <strong className="text-slate-900">{activeElection.title}</strong>.
              </p>
            </div>
            <span className="font-mono text-xs text-slate-600 tabular-nums">
              Match Threshold ≥ {similarityThreshold.toFixed(2)}
            </span>
          </div>

          {flowError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {flowError}
            </div>
          )}

          <LiveCameraScanner
            mode="verify"
            isDebugHudEnabled={isDebugHudEnabled}
            similarityThreshold={similarityThreshold}
            lastSimilarityScore={lastSimilarityScore}
            onThresholdChange={setSimilarityThreshold}
            onToggleDebugHud={setIsDebugHudEnabled}
            onEnrollmentComplete={async () => {}}
            onVerificationSample={handleVerificationSample}
            onCancel={() => setScreen('voter_home')}
          />
        </div>
      )}

      {/* SCREEN: OFFICIAL BALLOT CASTING */}
      {screen === 'ballot' && activeElection && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto max-w-2xl rounded-lg border border-slate-200 bg-white p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <p className="font-mono text-xs font-semibold text-emerald-700">
                Biometric Gate Unlocked · Single-Vote Session Active
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold text-slate-900">
                {activeElection.title}
              </h2>
            </div>
            <Lock className="h-4 w-4 text-emerald-600 shrink-0 mt-1" />
          </div>

          {flowError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {flowError}
            </div>
          )}

          <div className="space-y-2.5">
            {activeElection.candidates.map((cand, idx) => {
              const selected = selectedCandidateId === cand.candidateId;
              return (
                <button
                  key={cand.candidateId}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedCandidateId(cand.candidateId)}
                  className={`w-full rounded-md border p-4 text-left transition-all duration-150 ${
                    selected
                      ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        0{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">{cand.name}</p>
                        <p className="text-xs font-medium text-blue-700">{cand.partyOrSymbol}</p>
                      </div>
                    </div>
                    <div
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                        selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </div>
                  </div>
                  <p className="mt-2 pl-6 text-xs text-slate-600 leading-relaxed">
                    {cand.manifestoBio}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => setScreen('voter_home')}
              className="flex-1 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedCandidateId}
              onClick={() => setConfirmDialogOpen(true)}
              className="flex-[2] rounded-md bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-40"
            >
              Review &amp; Cast Ballot
            </button>
          </div>

          {confirmDialogOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
              >
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Confirm Ballot Submission
                </h3>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
                  <p className="text-slate-500">Selected Candidate</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {
                      activeElection.candidates.find((c) => c.candidateId === selectedCandidateId)
                        ?.name
                    }
                  </p>
                  <p className="font-mono text-blue-700">
                    {
                      activeElection.candidates.find((c) => c.candidateId === selectedCandidateId)
                        ?.partyOrSymbol
                    }
                  </p>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Submitting writes a single atomic vote lock for this election and issues an anonymized receipt. Your selection cannot be modified once cast.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={submittingVote}
                    onClick={() => setConfirmDialogOpen(false)}
                    className="rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={submittingVote}
                    onClick={handleCastVote}
                    className="rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {submittingVote ? 'Submitting Ballot…' : 'Confirm & Submit'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </motion.div>
      )}

      {/* SCREEN: DIGITAL VOTE RECEIPT TICKET */}
      {screen === 'receipt' && activeReceipt && (
        <LiveReceiptTicket
          receipt={activeReceipt}
          onReturnDashboard={() => setScreen('voter_home')}
        />
      )}

      {/* SCREEN: ADMIN ELECTION OFFICER CONSOLE */}
      {screen === 'admin' && user?.role === 'ADMIN' && (
        <div className="space-y-6">
          {/* Admin Header + Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Election Officer Admin Console
              </h2>
              <p className="text-xs text-slate-600">
                Create draft ballots, manage candidate slates, control poll lifecycles, and inspect live tallies.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAutoRefreshAdmin((p) => !p)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  autoRefreshAdmin
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${autoRefreshAdmin ? 'animate-spin' : ''}`} />
                <span>{autoRefreshAdmin ? 'Live Sync (4s)' : 'Auto-Sync Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => syncElectionsAndAudit(user)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await faceVoteApi.seedSampleElection();
                  setSelectedAdminElectionId(res.electionId);
                  await syncElectionsAndAudit(user);
                  setAdminStatus('Seeded Student Council General Election 2026 (ACTIVE).');
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Seed Sample Election</span>
              </button>
            </div>
          </div>

          {/* 4-Column Admin KPI Strip */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 lg:grid-cols-4">
            <div className="bg-white px-5 py-4">
              <p className="text-xs text-slate-500">Total Elections</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {elections.length}
              </p>
            </div>
            <div className="bg-white px-5 py-4">
              <p className="text-xs text-slate-500">Active Polls</p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums">
                {elections.filter((e) => e.status === 'ACTIVE').length}
              </p>
            </div>
            <div className="bg-white px-5 py-4">
              <p className="text-xs text-slate-500">Total Ballots Cast</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {elections.reduce((acc, e) => acc + e.totalVotes, 0)}
              </p>
            </div>
            <div className="bg-white px-5 py-4">
              <p className="text-xs text-slate-500">Audit Events Logged</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {auditLogs.length}
              </p>
            </div>
          </div>

          {adminStatus && (
            <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
              {adminStatus}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left: Create Election + Election Selector */}
            <div className="space-y-4 lg:col-span-5">
              <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Create New Election (Draft)
                </h3>
                <input
                  type="text"
                  value={newElectionTitle}
                  onChange={(e) => setNewElectionTitle(e.target.value)}
                  placeholder="Election title (e.g. Faculty Senate 2026)"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={newElectionDesc}
                  onChange={(e) => setNewElectionDesc(e.target.value)}
                  placeholder="Short description"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await faceVoteApi.createElection(
                        newElectionTitle,
                        newElectionDesc,
                        24
                      );
                      setNewElectionTitle('');
                      setNewElectionDesc('');
                      setSelectedAdminElectionId(res.electionId);
                      resetCandidateForm();
                      await syncElectionsAndAudit(user);
                      setAdminStatus('Created DRAFT election.');
                    } catch (err) {
                      setAdminStatus(
                        err instanceof Error ? err.message : 'Failed to create election.'
                      );
                    }
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Draft Election</span>
                </button>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Elections ({elections.length})
                </p>
                {elections.map((elec) => (
                  <button
                    key={elec.electionId}
                    type="button"
                    onClick={() => {
                      setSelectedAdminElectionId(elec.electionId);
                      resetCandidateForm();
                    }}
                    className={`w-full rounded-md border p-3 text-left text-xs transition-colors ${
                      adminElection?.electionId === elec.electionId
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex justify-between font-mono">
                      <span>{elec.status}</span>
                      <span className="tabular-nums">{elec.totalVotes} votes</span>
                    </div>
                    <p className="mt-1 font-medium">{elec.title}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Right: Selected Election Lifecycle & Live Candidate Tallies */}
            <div className="space-y-4 lg:col-span-7">
              {adminElection && (
                <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs font-semibold text-blue-700">
                        Lifecycle · {adminElection.status}
                      </p>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {adminElection.title}
                      </h3>
                      <p className="text-xs text-slate-600">{adminElection.description}</p>
                    </div>

                    <div className="flex gap-2">
                      {adminElection.status === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await faceVoteApi.transitionElectionStatus(
                                adminElection.electionId,
                                'ACTIVE'
                              );
                              await syncElectionsAndAudit(user);
                              setAdminStatus('Election started (ACTIVE).');
                            } catch (err) {
                              setAdminStatus(
                                err instanceof Error ? err.message : 'Cannot start election.'
                              );
                            }
                          }}
                          className="rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
                        >
                          Start Election
                        </button>
                      )}
                      {adminElection.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await faceVoteApi.transitionElectionStatus(
                              adminElection.electionId,
                              'CLOSED'
                            );
                            await syncElectionsAndAudit(user);
                            setAdminStatus('Election closed.');
                          }}
                          className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          Close Election
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Candidates & Live Tallies */}
                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                    {adminElection.candidates.length === 0 ? (
                      <p className="py-4 text-xs text-slate-500">
                        No candidates added yet. Add at least 2 candidates below before starting this election.
                      </p>
                    ) : (
                      adminElection.candidates.map((cand) => {
                        const share =
                          adminElection.totalVotes > 0
                            ? Math.round((cand.voteCount / adminElection.totalVotes) * 100)
                            : 0;
                        return (
                          <div key={cand.candidateId} className="py-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <span className="font-semibold text-slate-900">{cand.name}</span>
                                <span className="ml-2 font-mono text-blue-700">
                                  {cand.partyOrSymbol}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {cand.voteCount} votes ({share}%)
                                </span>
                                {adminElection.status === 'DRAFT' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => startEditCandidate(cand)}
                                      className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                      aria-label="Edit candidate"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await faceVoteApi.deleteCandidate(
                                          adminElection.electionId,
                                          cand.candidateId
                                        );
                                        await syncElectionsAndAudit(user);
                                      }}
                                      className="rounded p-1 text-red-600 hover:bg-red-50 hover:text-red-800"
                                      aria-label="Remove candidate"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded bg-slate-100">
                              <div
                                className="h-full bg-blue-600 transition-all duration-300"
                                style={{ width: `${share}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {adminElection.status === 'DRAFT' && (
                    <div className="border-t border-slate-200 pt-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-slate-800">
                          {editingCandidateId ? 'Edit Candidate' : 'Add Candidate'}
                        </p>
                        {editingCandidateId && (
                          <button
                            type="button"
                            onClick={resetCandidateForm}
                            className="text-xs text-slate-500 hover:text-slate-800"
                          >
                            Cancel edit
                          </button>
                        )}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={candName}
                          onChange={(e) => setCandName(e.target.value)}
                          placeholder="Candidate name"
                          className="rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={candParty}
                          onChange={(e) => setCandParty(e.target.value)}
                          placeholder="Party / Symbol"
                          className="rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        value={candBio}
                        onChange={(e) => setCandBio(e.target.value)}
                        placeholder="Manifesto / Bio"
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await faceVoteApi.saveCandidate(adminElection.electionId, {
                              candidateId: editingCandidateId ?? undefined,
                              name: candName,
                              partyOrSymbol: candParty,
                              manifestoBio: candBio,
                            });
                            resetCandidateForm();
                            await syncElectionsAndAudit(user);
                            setAdminStatus(
                              editingCandidateId ? 'Candidate updated.' : 'Candidate added.'
                            );
                          } catch (err) {
                            setAdminStatus(
                              err instanceof Error ? err.message : 'Failed to save candidate.'
                            );
                          }
                        }}
                        className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
                      >
                        {editingCandidateId ? 'Save Candidate Changes' : 'Add Candidate to Ballot'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Searchable & Expandable Audit Logs */}
              <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-slate-700" />
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Tamper-Evident Audit Ledger
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-[11px]">
                      {(['ALL', 'SUCCESS', 'DENIED'] as AuditFilter[]).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setAuditFilter(f)}
                          className={`rounded px-2.5 py-1 font-medium transition-colors ${
                            auditFilter === f
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                    <input
                      type="search"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Filter action…"
                      className="w-36 rounded-md border border-slate-200 px-2.5 py-1 text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {filteredAuditLogs.map((log) => {
                    const expanded = expandedLogId === log.logId;
                    return (
                      <div key={log.logId} className="py-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedLogId(expanded ? null : log.logId)
                          }
                          className="w-full text-left text-xs flex flex-wrap justify-between gap-2 hover:bg-slate-50 rounded px-1 py-0.5 transition-colors"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-semibold text-slate-900">
                              {log.action}
                            </span>
                            <span className="ml-2 text-slate-600">{log.detail}</span>
                          </div>
                          <span
                            className={`font-mono shrink-0 tabular-nums ${
                              log.outcome === 'SUCCESS' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {log.outcome} · #{log.sequenceNumber}
                          </span>
                        </button>
                        {expanded && (
                          <div className="mt-1.5 rounded bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-600 space-y-1">
                            <p className="truncate">Resource: {log.targetResource}</p>
                            <p className="truncate">Prev Hash: {log.prevEntryHash}</p>
                            <p className="truncate text-slate-900">Entry Hash: {log.entryHash}</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
