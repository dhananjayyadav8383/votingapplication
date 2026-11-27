export type UserRole = 'VOTER' | 'ADMIN';
export type ElectionStatus = 'DRAFT' | 'ACTIVE' | 'CLOSED';

export interface AppUser {
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  isFaceEnrolled: boolean;
  enrollmentStatus: 'PENDING' | 'VERIFIED';
  faceTemplateVersion: number;
}

export interface CandidateDto {
  candidateId: string;
  name: string;
  partyOrSymbol: string;
  manifestoBio: string;
  positionOrder: number;
  voteCount: number;
}

export interface ReceiptDto {
  electionId: string;
  electionTitle: string;
  receiptCode: string;
  castAtIso: string;
  verificationHash: string;
}

export interface ElectionDto {
  electionId: string;
  title: string;
  description: string;
  status: ElectionStatus;
  startAt: string;
  endAt: string;
  eligibleVoterCount: number;
  totalVotes: number;
  candidates: CandidateDto[];
  hasVoted: boolean;
  receipt: ReceiptDto | null;
}

export interface AuditLogDto {
  logId: string;
  sequenceNumber: number;
  action: string;
  actorUidHash: string;
  actorRole: UserRole | 'SYSTEM';
  targetResource: string;
  outcome: 'SUCCESS' | 'DENIED';
  detail: string;
  prevEntryHash: string;
  entryHash: string;
  timestamp: string;
}

const TOKEN_STORAGE_KEY = 'facevote_session_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(path, { ...init, headers });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? `Request failed (${response.status})`);
  }
  return data;
}

export const faceVoteApi = {
  getSession: () => apiFetch<{ user: AppUser }>('/api/auth/session'),
  login: (email: string, password: string) =>
    apiFetch<{ token: string; user: AppUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: {
    fullName: string;
    voterId: string;
    email: string;
    password: string;
  }) =>
    apiFetch<{ token: string; user: AppUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  enrollFace: (embedding: number[], framesAveraged = 3) =>
    apiFetch<{ user: AppUser; templateHash: string }>('/api/biometrics/enroll', {
      method: 'POST',
      body: JSON.stringify({ embedding, framesAveraged }),
    }),
  verifyFace: (electionId: string, embedding: number[], threshold: number) =>
    apiFetch<{
      matched: boolean;
      similarityScore: number;
      threshold: number;
      verificationToken?: string;
    }>('/api/biometrics/verify', {
      method: 'POST',
      body: JSON.stringify({ electionId, embedding, threshold }),
    }),
  getElections: () =>
    apiFetch<{ elections: ElectionDto[]; vivaDemoResetEnabled: boolean }>('/api/elections'),
  castVote: (electionId: string, candidateId: string, verificationToken: string) =>
    apiFetch<{ receipt: ReceiptDto }>('/api/votes/cast', {
      method: 'POST',
      body: JSON.stringify({ electionId, candidateId, verificationToken }),
    }),
  createElection: (title: string, description: string, durationHours: number) =>
    apiFetch<{ electionId: string }>('/api/admin/elections', {
      method: 'POST',
      body: JSON.stringify({ title, description, durationHours }),
    }),
  saveCandidate: (
    electionId: string,
    payload: {
      candidateId?: string;
      name: string;
      partyOrSymbol: string;
      manifestoBio: string;
    }
  ) =>
    apiFetch<{ ok: boolean }>(`/api/admin/elections/${electionId}/candidates`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteCandidate: (electionId: string, candidateId: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/elections/${electionId}/candidates/${candidateId}`, {
      method: 'DELETE',
    }),
  transitionElectionStatus: (electionId: string, status: ElectionStatus) =>
    apiFetch<{ ok: boolean }>(`/api/admin/elections/${electionId}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),
  seedSampleElection: () =>
    apiFetch<{ electionId: string }>('/api/admin/seed-sample', { method: 'POST' }),
  getAuditLogs: () => apiFetch<{ logs: AuditLogDto[] }>('/api/admin/audit-logs'),
  resetMyVote: () => apiFetch<{ cleared: number }>('/api/demo/reset-my-vote', { method: 'POST' }),
  resetMyFace: () => apiFetch<{ user: AppUser }>('/api/demo/reset-my-face', { method: 'POST' }),
};
