import { useMemo, useState } from 'react';
import { Check, Copy, Edit3, Plus, Trash2 } from 'lucide-react';
import { STEP4_ANDROID_FILES } from '../data/step4Data';

type ElectionStatus = 'DRAFT' | 'ACTIVE' | 'CLOSED';

interface SimCandidate {
  id: string;
  name: string;
  party: string;
  bio: string;
  photoUrl?: string;
  voteCount: number;
}

interface SimElection {
  id: string;
  title: string;
  description: string;
  status: ElectionStatus;
  startAt: string;
  endAt: string;
  candidates: SimCandidate[];
}

const INITIAL_ELECTIONS: SimElection[] = [
  {
    id: 'elec_2026_senate',
    title: '2026 University Senate Election',
    description: 'Annual election for Student Body President and Academic Representatives.',
    status: 'ACTIVE',
    startAt: '2026-11-27 08:00',
    endAt: '2026-11-28 20:00',
    candidates: [
      {
        id: 'c1',
        name: 'Maya Lin',
        party: 'Academic Reform Coalition',
        bio: '24/7 engineering lab access and open student budget ledgers.',
        photoUrl: 'https://cdn.example.org/candidates/maya.jpg',
        voteCount: 142,
      },
      {
        id: 'c2',
        name: 'Daniel Okafor',
        party: 'Civic Digital Alliance',
        bio: 'Accessible campus transit and transparent senate voting records.',
        voteCount: 118,
      },
      {
        id: 'c3',
        name: 'Priya Nair',
        party: 'Independent Slate',
        bio: 'Expanding graduate research stipends and cross-faculty grants.',
        voteCount: 84,
      },
    ],
  },
  {
    id: 'elec_2026_lab_board',
    title: 'Robotics Lab Governance Board',
    description: 'Draft election for workshop safety officers and equipment leads.',
    status: 'DRAFT',
    startAt: '2026-12-01 09:00',
    endAt: '2026-12-02 18:00',
    candidates: [
      {
        id: 'c4',
        name: 'Elena Vance',
        party: 'Systems Track',
        bio: 'Automated lab inventory and weekend mentor hours.',
        voteCount: 0,
      },
    ],
  },
];

const ELIGIBLE_VOTERS = 500;

export function Step4AdminDashboardView() {
  const [elections, setElections] = useState<SimElection[]>(INITIAL_ELECTIONS);
  const [selectedId, setSelectedId] = useState<string>(INITIAL_ELECTIONS[0].id);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create election form
  const [showNewElection, setShowNewElection] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>('');
  const [newDesc, setNewDesc] = useState<string>('');
  const [newHours, setNewHours] = useState<string>('24');

  // Add/Edit candidate form
  const [editingCandidateId, setEditingCandidateId] = useState<string | null>(null);
  const [showCandidateForm, setShowCandidateForm] = useState<boolean>(false);
  const [candName, setCandName] = useState<string>('');
  const [candParty, setCandParty] = useState<string>('');
  const [candBio, setCandBio] = useState<string>('');
  const [candPhoto, setCandPhoto] = useState<string>('');

  const [selectedFileId, setSelectedFileId] = useState<string>(STEP4_ANDROID_FILES[0].id);
  const [copiedFile, setCopiedFile] = useState<boolean>(false);

  const selectedElection = useMemo(
    () => elections.find((e) => e.id === selectedId) ?? elections[0],
    [elections, selectedId]
  );

  const totalVotes = useMemo(
    () => selectedElection.candidates.reduce((sum, c) => sum + c.voteCount, 0),
    [selectedElection]
  );

  const turnoutPct = Math.min(100, Math.round((totalVotes / ELIGIBLE_VOTERS) * 100));

  const handleCreateElection = () => {
    if (newTitle.trim().length < 4) {
      setErrorMsg('Election title must be at least 4 characters.');
      return;
    }
    const id = `elec_${Date.now().toString(36)}`;
    const hrs = Math.max(1, parseInt(newHours, 10) || 24);
    const created: SimElection = {
      id,
      title: newTitle.trim(),
      description: newDesc.trim() || 'No description provided.',
      status: 'DRAFT',
      startAt: '2026-11-27 09:00',
      endAt: `2026-11-27 +${hrs}h`,
      candidates: [],
    };
    setElections((prev) => [created, ...prev]);
    setSelectedId(id);
    setNewTitle('');
    setNewDesc('');
    setShowNewElection(false);
    setErrorMsg(null);
  };

  const openAddCandidate = () => {
    setEditingCandidateId(null);
    setCandName('');
    setCandParty('');
    setCandBio('');
    setCandPhoto('');
    setShowCandidateForm(true);
    setErrorMsg(null);
  };

  const openEditCandidate = (c: SimCandidate) => {
    setEditingCandidateId(c.id);
    setCandName(c.name);
    setCandParty(c.party);
    setCandBio(c.bio);
    setCandPhoto(c.photoUrl ?? '');
    setShowCandidateForm(true);
    setErrorMsg(null);
  };

  const handleSaveCandidate = () => {
    if (candName.trim().length < 2 || !candParty.trim()) {
      setErrorMsg('Candidate name and party/symbol are required.');
      return;
    }
    setElections((prev) =>
      prev.map((el) => {
        if (el.id !== selectedElection.id) return el;
        if (editingCandidateId) {
          return {
            ...el,
            candidates: el.candidates.map((c) =>
              c.id === editingCandidateId
                ? {
                    ...c,
                    name: candName.trim(),
                    party: candParty.trim(),
                    bio: candBio.trim(),
                    photoUrl: candPhoto.trim() || undefined,
                  }
                : c
            ),
          };
        }
        return {
          ...el,
          candidates: [
            ...el.candidates,
            {
              id: `cand_${Date.now().toString(36)}`,
              name: candName.trim(),
              party: candParty.trim(),
              bio: candBio.trim(),
              photoUrl: candPhoto.trim() || undefined,
              voteCount: 0,
            },
          ],
        };
      })
    );
    setShowCandidateForm(false);
    setEditingCandidateId(null);
    setErrorMsg(null);
  };

  const handleDeleteCandidate = (candId: string) => {
    setElections((prev) =>
      prev.map((el) =>
        el.id === selectedElection.id
          ? { ...el, candidates: el.candidates.filter((c) => c.id !== candId) }
          : el
      )
    );
  };

  const handleTransition = (target: ElectionStatus) => {
    if (selectedElection.status === 'DRAFT' && target === 'ACTIVE') {
      if (selectedElection.candidates.length < 2) {
        setErrorMsg('Add at least 2 candidates before activating this election.');
        return;
      }
    }
    setElections((prev) =>
      prev.map((el) => (el.id === selectedElection.id ? { ...el, status: target } : el))
    );
    setShowCandidateForm(false);
    setErrorMsg(null);
  };

  const handleSimulateLiveVote = (candId: string) => {
    if (selectedElection.status !== 'ACTIVE') return;
    setElections((prev) =>
      prev.map((el) =>
        el.id === selectedElection.id
          ? {
              ...el,
              candidates: el.candidates.map((c) =>
                c.id === candId ? { ...c, voteCount: c.voteCount + 1 } : c
              ),
            }
          : el
      )
    );
  };

  const selectedFile =
    STEP4_ANDROID_FILES.find((f) => f.id === selectedFileId) ?? STEP4_ANDROID_FILES[0];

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
          Step 4 · Election &amp; Candidate Management (Admin Flow)
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          Admin Dashboard, Lifecycle Controls &amp; Live Tallies
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Interactive simulation of <code className="font-mono text-xs">AdminDashboardScreen</code>{' '}
          backed by real-time Firestore snapshot listeners. Create DRAFT elections, edit
          candidates before launch, toggle <span className="font-mono text-xs">DRAFT → ACTIVE → CLOSED</span>,
          and simulate incoming voter ballots to watch live tallies and turnout update.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Interactive Admin Console */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex flex-wrap gap-1.5">
                {elections.map((el) => (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(el.id);
                      setShowCandidateForm(false);
                      setErrorMsg(null);
                    }}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      el.id === selectedElection.id
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {el.title} · {el.status}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowNewElection((v) => !v);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Election</span>
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                {errorMsg}
              </div>
            )}

            {showNewElection && (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-900">Create New Election (DRAFT)</p>
                <input
                  type="text"
                  placeholder="Election title (min 4 chars)"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Description"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    value={newHours}
                    onChange={(e) => setNewHours(e.target.value)}
                    className="w-24 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono text-slate-900"
                  />
                  <span className="text-xs text-slate-600">hours window</span>
                  <div className="ml-auto flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewElection(false)}
                      className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateElection}
                      className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                    >
                      Create Draft
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-blue-700">
                    STATUS: {selectedElection.status}
                  </p>
                  <h2 className="mt-0.5 text-lg font-semibold text-slate-900">
                    {selectedElection.title}
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {selectedElection.startAt} → {selectedElection.endAt}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                {selectedElection.description}
              </p>

              {/* Turnout Progress */}
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-700">
                    Total Votes Cast:{' '}
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {totalVotes}
                    </span>
                  </span>
                  <span className="font-mono text-slate-700 tabular-nums">
                    Turnout {turnoutPct}% ({totalVotes}/{ELIGIBLE_VOTERS} eligible)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-blue-700 transition-all duration-200"
                    style={{ width: `${turnoutPct}%` }}
                  />
                </div>
              </div>

              {/* Lifecycle Controls */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {selectedElection.status === 'DRAFT' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleTransition('ACTIVE')}
                      className="rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                    >
                      Start Election (ACTIVE)
                    </button>
                    <button
                      type="button"
                      onClick={openAddCandidate}
                      className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      Add Candidate
                    </button>
                  </>
                )}
                {selectedElection.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => handleTransition('CLOSED')}
                    className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    Close Election (CLOSED)
                  </button>
                )}
                {selectedElection.status === 'CLOSED' && (
                  <p className="text-xs font-medium text-slate-500">
                    Election closed. Candidate roster and tallies are permanently frozen.
                  </p>
                )}
              </div>
            </div>

            {showCandidateForm && selectedElection.status === 'DRAFT' && (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <p className="text-xs font-semibold text-slate-900">
                  {editingCandidateId ? 'Edit Candidate' : 'Add Candidate'}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Candidate name"
                    value={candName}
                    onChange={(e) => setCandName(e.target.value)}
                    className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                  <input
                    type="text"
                    placeholder="Party / Symbol"
                    value={candParty}
                    onChange={(e) => setCandParty(e.target.value)}
                    className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Manifesto / bio"
                  value={candBio}
                  onChange={(e) => setCandBio(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
                <input
                  type="text"
                  placeholder="Optional photo URL"
                  value={candPhoto}
                  onChange={(e) => setCandPhoto(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCandidateForm(false)}
                    className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCandidate}
                    className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                  >
                    Save Candidate
                  </button>
                </div>
              </div>
            )}

            {/* Candidate Roster & Live Tally */}
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  Candidates ({selectedElection.candidates.length})
                </h3>
                {selectedElection.status === 'ACTIVE' && (
                  <span className="text-[11px] text-slate-500">
                    Click +1 Vote on any candidate to test live listener tally
                  </span>
                )}
              </div>

              {selectedElection.candidates.length === 0 ? (
                <div className="rounded-md border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                  No candidates yet. Add at least 2 candidates before starting this election.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                  {selectedElection.candidates.map((cand) => {
                    const share =
                      totalVotes > 0 ? Math.round((cand.voteCount / totalVotes) * 100) : 0;
                    return (
                      <div key={cand.id} className="p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">{cand.name}</p>
                            <p className="text-xs text-blue-700">{cand.party}</p>
                            {cand.bio && (
                              <p className="mt-1 text-xs text-slate-600">{cand.bio}</p>
                            )}
                            {cand.photoUrl && (
                              <p className="mt-1 font-mono text-[11px] text-slate-400 truncate">
                                photo: {cand.photoUrl}
                              </p>
                            )}
                          </div>

                          {selectedElection.status === 'DRAFT' ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditCandidate(cand)}
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                aria-label="Edit candidate"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCandidate(cand.id)}
                                className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                                aria-label="Remove candidate"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                {cand.voteCount} ({share}%)
                              </span>
                              {selectedElection.status === 'ACTIVE' && (
                                <button
                                  type="button"
                                  onClick={() => handleSimulateLiveVote(cand.id)}
                                  className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  +1 Vote
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {selectedElection.status !== 'DRAFT' && (
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full bg-slate-800 transition-all duration-200"
                              style={{ width: `${share}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Step 4 Kotlin Source Browser */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-700 mb-2.5">
              Step 4 Kotlin Implementation Files ({STEP4_ANDROID_FILES.length} modules)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {STEP4_ANDROID_FILES.map((file) => {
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
