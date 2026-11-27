import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

type UserRole = 'VOTER' | 'ADMIN';
type ElectionStatus = 'DRAFT' | 'ACTIVE' | 'CLOSED';

interface StoredUser {
  uid: string;
  email: string;
  fullName: string;
  voterIdentifierHash: string;
  role: UserRole;
  passwordSalt: string;
  passwordHash: string;
  isFaceEnrolled: boolean;
  enrollmentStatus: 'PENDING' | 'VERIFIED';
  faceTemplateVersion: number;
  createdAt: string;
}

interface StoredFaceTemplate {
  uid: string;
  encryptedEmbeddingBase64: string;
  ivBase64: string;
  authTagBase64: string;
  templateHashSha256: string;
  embeddingDim: number;
  modelVersion: string;
  framesAveraged: number;
  templateStatus: 'ACTIVE' | 'RESET_PENDING';
  enrolledAt: string;
}

interface StoredCandidate {
  candidateId: string;
  name: string;
  partyOrSymbol: string;
  manifestoBio: string;
  positionOrder: number;
  voteCount: number;
}

interface StoredElection {
  electionId: string;
  title: string;
  description: string;
  status: ElectionStatus;
  startAt: string;
  endAt: string;
  eligibleVoterCount: number;
  totalVotes: number;
  createdBy: string;
  createdAt: string;
  candidates: StoredCandidate[];
}

interface StoredVote {
  voteId: string; // deterministic: `${electionId}_${uid}`
  electionId: string;
  electionTitle: string;
  uid: string;
  candidateId: string;
  receiptCode: string;
  castAtIso: string;
  verificationHash: string;
  biometricMatchBucket: 'HIGH' | 'STANDARD';
  similarityScore: number;
  votedAt: string;
}

interface StoredAuditLog {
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

interface StoreData {
  users: Record<string, StoredUser>;
  faceTemplates: Record<string, StoredFaceTemplate>;
  elections: Record<string, StoredElection>;
  votes: Record<string, StoredVote>;
  auditLogs: StoredAuditLog[];
  vivaDemoResetEnabled: boolean;
}

function parsePortArg(): number {
  const idx = process.argv.indexOf('--port');
  if (idx !== -1 && process.argv[idx + 1]) {
    const parsed = Number(process.argv[idx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return Number(process.env.PORT ?? 3000);
}

const PORT = parsePortArg();
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'facevote-store.json');

// Derived per-instance runtime secret if env var is not configured
const SESSION_SECRET =
  process.env.SESSION_SECRET ?? crypto.randomBytes(32).toString('hex');
const BIOMETRIC_MASTER_KEY = crypto
  .createHash('sha256')
  .update(process.env.BIOMETRIC_MASTER_SECRET ?? `${SESSION_SECRET}:biometric-aes-256`)
  .digest();

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const resolvedSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, resolvedSalt, 64).toString('hex');
  return { salt: resolvedSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function signToken(payload: Record<string, unknown>, ttlSeconds: number): string {
  const body = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken<T extends Record<string, unknown>>(token: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T & {
      exp?: number;
    };
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function encryptEmbedding(vector: number[]): {
  encryptedEmbeddingBase64: string;
  ivBase64: string;
  authTagBase64: string;
  templateHashSha256: string;
} {
  const floatBuffer = Buffer.allocUnsafe(vector.length * 4);
  vector.forEach((value, idx) => floatBuffer.writeFloatLE(value, idx * 4));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', BIOMETRIC_MASTER_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(floatBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const templateHashSha256 = crypto.createHash('sha256').update(floatBuffer).digest('hex');
  floatBuffer.fill(0);
  return {
    encryptedEmbeddingBase64: encrypted.toString('base64'),
    ivBase64: iv.toString('base64'),
    authTagBase64: authTag.toString('base64'),
    templateHashSha256,
  };
}

function decryptEmbedding(template: StoredFaceTemplate): number[] {
  const iv = Buffer.from(template.ivBase64, 'base64');
  const authTag = Buffer.from(template.authTagBase64, 'base64');
  const ciphertext = Buffer.from(template.encryptedEmbeddingBase64, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', BIOMETRIC_MASTER_KEY, iv);
  decipher.setAuthTag(authTag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const count = Math.floor(plain.length / 4);
  const result = new Array<number>(count);
  for (let i = 0; i < count; i++) {
    result[i] = plain.readFloatLE(i * 4);
  }
  plain.fill(0);
  return result;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom < 1e-12) return 0;
  return dot / denom;
}

function createInitialStore(): StoreData {
  const now = Date.now();
  const adminPwd = hashPassword('Admin@2026');
  const voterPwd = hashPassword('Voter@2026');

  const adminUser: StoredUser = {
    uid: 'usr_admin_officer',
    email: 'admin@facevote.edu',
    fullName: 'Chief Election Officer',
    voterIdentifierHash: sha256Hex('OFFICER-001'),
    role: 'ADMIN',
    passwordSalt: adminPwd.salt,
    passwordHash: adminPwd.hash,
    isFaceEnrolled: true,
    enrollmentStatus: 'VERIFIED',
    faceTemplateVersion: 1,
    createdAt: new Date(now - 86_400_000).toISOString(),
  };

  const demoVoter: StoredUser = {
    uid: 'usr_voter_demo',
    email: 'voter@facevote.edu',
    fullName: 'Alex Rivera',
    voterIdentifierHash: sha256Hex('STU-2026-0419'),
    role: 'VOTER',
    passwordSalt: voterPwd.salt,
    passwordHash: voterPwd.hash,
    isFaceEnrolled: false,
    enrollmentStatus: 'PENDING',
    faceTemplateVersion: 0,
    createdAt: new Date(now - 3_600_000).toISOString(),
  };

  const electionId = 'elec_student_council_2026';
  const initialElection: StoredElection = {
    electionId,
    title: 'Student Council General Election 2026',
    description:
      'Annual university-wide election for Executive Student Council President and Senate representatives.',
    status: 'ACTIVE',
    startAt: new Date(now - 3_600_000).toISOString(),
    endAt: new Date(now + 44 * 3_600_000).toISOString(),
    eligibleVoterCount: 500,
    totalVotes: 42,
    createdBy: adminUser.uid,
    createdAt: new Date(now - 7_200_000).toISOString(),
    candidates: [
      {
        candidateId: 'cand_maya_lin',
        name: 'Maya Lin',
        partyOrSymbol: 'Academic Reform Coalition ✦',
        manifestoBio:
          '24/7 engineering lab access, open departmental budgets, and expanded research stipends.',
        positionOrder: 1,
        voteCount: 16,
      },
      {
        candidateId: 'cand_daniel_okafor',
        name: 'Daniel Okafor',
        partyOrSymbol: 'Civic Digital Alliance ◈',
        manifestoBio:
          'Campus-wide transit passes, transparent senate voting records, and faster student aid.',
        positionOrder: 2,
        voteCount: 12,
      },
      {
        candidateId: 'cand_priya_nair',
        name: 'Priya Nair',
        partyOrSymbol: 'Sustainability First ❖',
        manifestoBio:
          '100% renewable campus microgrid transition, zero-waste dining halls, and bike-share hubs.',
        positionOrder: 3,
        voteCount: 9,
      },
      {
        candidateId: 'cand_lucas_morales',
        name: 'Lucas Morales',
        partyOrSymbol: 'Independent Campus Voice ▲',
        manifestoBio:
          'Student housing rent caps, peer mental-health hubs, and weekend library extensions.',
        positionOrder: 4,
        voteCount: 5,
      },
    ],
  };

  const genesisHash = sha256Hex('GENESIS:FACEVOTE:2026');
  return {
    users: {
      [adminUser.uid]: adminUser,
      [demoVoter.uid]: demoVoter,
    },
    faceTemplates: {},
    elections: {
      [electionId]: initialElection,
    },
    votes: {},
    auditLogs: [
      {
        logId: 'log_0001',
        sequenceNumber: 1,
        action: 'ELECTION_PUBLISHED',
        actorUidHash: sha256Hex(adminUser.uid).slice(0, 16),
        actorRole: 'ADMIN',
        targetResource: `elections/${electionId}`,
        outcome: 'SUCCESS',
        detail: 'Seeded Student Council General Election 2026 (ACTIVE)',
        prevEntryHash: genesisHash,
        entryHash: sha256Hex(`${genesisHash}:ELECTION_PUBLISHED:${electionId}`),
        timestamp: new Date(now - 3_600_000).toISOString(),
      },
    ],
    vivaDemoResetEnabled: true,
  };
}

function loadStore(): StoreData {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    return JSON.parse(raw) as StoreData;
  } catch {
    const initial = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
}

let store: StoreData = loadStore();

function saveStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2));
  fs.renameSync(tempPath, STORE_PATH);
}

function appendAudit(
  action: string,
  actorUid: string,
  actorRole: UserRole | 'SYSTEM',
  targetResource: string,
  outcome: 'SUCCESS' | 'DENIED',
  detail: string
) {
  const prev = store.auditLogs[store.auditLogs.length - 1];
  const prevHash = prev?.entryHash ?? sha256Hex('GENESIS:FACEVOTE:2026');
  const seq = (prev?.sequenceNumber ?? 0) + 1;
  const timestamp = new Date().toISOString();
  const actorUidHash = sha256Hex(actorUid).slice(0, 16);
  const entryHash = sha256Hex(`${prevHash}:${seq}:${action}:${actorUidHash}:${targetResource}:${outcome}`);

  store.auditLogs.push({
    logId: `log_${String(seq).padStart(4, '0')}`,
    sequenceNumber: seq,
    action,
    actorUidHash,
    actorRole,
    targetResource,
    outcome,
    detail,
    prevEntryHash: prevHash,
    entryHash,
    timestamp,
  });
}

interface AuthedRequest extends Request {
  user?: StoredUser;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    res.status(401).json({ error: 'Authentication token required.' });
    return;
  }
  const claims = verifyToken<{ uid: string; role: UserRole; type?: string }>(token);
  if (!claims || claims.type !== 'session') {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const user = store.users[claims.uid];
  if (!user) {
    res.status(401).json({ error: 'User account not found.' });
    return;
  }
  req.user = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (req.user?.role !== 'ADMIN') {
    res.status(403).json({ error: 'Admin Election Officer privileges required.' });
    return;
  }
  next();
}

function sanitizeUser(user: StoredUser) {
  return {
    uid: user.uid,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isFaceEnrolled: user.isFaceEnrolled,
    enrollmentStatus: user.enrollmentStatus,
    faceTemplateVersion: user.faceTemplateVersion,
  };
}

function fiveMinuteIsoBucket(): string {
  const bucketMs = Math.floor(Date.now() / 300_000) * 300_000;
  return new Date(bucketMs).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const wasmDir = path.resolve(process.cwd(), 'node_modules/@mediapipe/tasks-vision/wasm');
  if (fs.existsSync(wasmDir)) {
    app.use('/mediapipe-wasm', express.static(wasmDir));
  }

  // -------------------------------------------------------------------------
  // Auth Endpoints
  // -------------------------------------------------------------------------
  app.get('/api/auth/session', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.user!) });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    const user = Object.values(store.users).find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signToken({ uid: user.uid, role: user.role, type: 'session' }, 60 * 60 * 12);
    appendAudit('AUTH_LOGIN', user.uid, user.role, `users/${user.uid}`, 'SUCCESS', 'Signed in');
    saveStore();

    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/register', (req, res) => {
    const fullName = String(req.body?.fullName ?? '').trim();
    const voterId = String(req.body?.voterId ?? '').trim().toUpperCase();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Enter your full legal name.' });
      return;
    }
    if (voterId.length < 5) {
      res.status(400).json({ error: 'Enter a valid Voter / Student ID (min 5 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 8 || !/\d/.test(password) || !/[A-Z]/.test(password)) {
      res.status(400).json({
        error: 'Password must be at least 8 characters with 1 uppercase letter and 1 digit.',
      });
      return;
    }
    if (Object.values(store.users).some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account already exists for this email address.' });
      return;
    }

    const uid = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const { salt, hash } = hashPassword(password);
    const newUser: StoredUser = {
      uid,
      email,
      fullName,
      voterIdentifierHash: sha256Hex(voterId),
      role: 'VOTER',
      passwordSalt: salt,
      passwordHash: hash,
      isFaceEnrolled: false,
      enrollmentStatus: 'PENDING',
      faceTemplateVersion: 0,
      createdAt: new Date().toISOString(),
    };

    store.users[uid] = newUser;
    appendAudit('VOTER_REGISTERED', uid, 'VOTER', `users/${uid}`, 'SUCCESS', 'Self-registered VOTER');
    saveStore();

    const token = signToken({ uid, role: 'VOTER', type: 'session' }, 60 * 60 * 12);
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  // -------------------------------------------------------------------------
  // Biometrics (AES-256-GCM Encrypted Templates + Cosine Verification)
  // -------------------------------------------------------------------------
  app.post('/api/biometrics/enroll', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const embedding = req.body?.embedding;
    const framesAveraged = Number(req.body?.framesAveraged ?? 3);

    if (!Array.isArray(embedding) || embedding.length < 64 || embedding.length > 512) {
      res.status(400).json({ error: 'Invalid normalized embedding vector.' });
      return;
    }
    const cleanVec = embedding.map((n) => Number(n));
    if (cleanVec.some((n) => !Number.isFinite(n))) {
      res.status(400).json({ error: 'Embedding contains non-finite numbers.' });
      return;
    }

    const existingTemplate = store.faceTemplates[user.uid];
    if (
      existingTemplate &&
      existingTemplate.templateStatus === 'ACTIVE' &&
      !store.vivaDemoResetEnabled
    ) {
      appendAudit(
        'FACE_ENROLL',
        user.uid,
        user.role,
        `face_templates/${user.uid}`,
        'DENIED',
        'Write-once face template lock prevented overwrite'
      );
      saveStore();
      res.status(403).json({
        error: 'Face template already enrolled. Admin reset required to re-enroll.',
      });
      return;
    }

    const encrypted = encryptEmbedding(cleanVec);
    store.faceTemplates[user.uid] = {
      uid: user.uid,
      ...encrypted,
      embeddingDim: cleanVec.length,
      modelVersion: 'mediapipe-facevote-128d',
      framesAveraged,
      templateStatus: 'ACTIVE',
      enrolledAt: new Date().toISOString(),
    };

    user.isFaceEnrolled = true;
    user.enrollmentStatus = 'VERIFIED';
    user.faceTemplateVersion += 1;

    appendAudit(
      'FACE_ENROLLED',
      user.uid,
      user.role,
      `face_templates/${user.uid}`,
      'SUCCESS',
      `AES-256-GCM template (${cleanVec.length}-D, ${framesAveraged} frames averaged)`
    );
    saveStore();

    res.json({ user: sanitizeUser(user), templateHash: encrypted.templateHashSha256 });
  });

  app.post('/api/biometrics/verify', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const electionId = String(req.body?.electionId ?? '');
    const embedding = req.body?.embedding;
    const threshold = Math.min(0.95, Math.max(0.7, Number(req.body?.threshold ?? 0.78)));

    if (!electionId || !store.elections[electionId]) {
      res.status(404).json({ error: 'Election not found.' });
      return;
    }
    const voteKey = `${electionId}_${user.uid}`;
    if (store.votes[voteKey]) {
      res.status(409).json({
        error: 'You have already cast your ballot in this election.',
        alreadyVoted: true,
        receipt: store.votes[voteKey],
      });
      return;
    }

    const template = store.faceTemplates[user.uid];
    if (!template || template.templateStatus !== 'ACTIVE' || !user.isFaceEnrolled) {
      res.status(400).json({ error: 'No active enrolled face template found. Enroll first.' });
      return;
    }
    if (!Array.isArray(embedding) || embedding.length !== template.embeddingDim) {
      res.status(400).json({ error: 'Embedding dimension mismatch.' });
      return;
    }

    const liveVec = embedding.map((n) => Number(n));
    const storedVec = decryptEmbedding(template);
    const similarityScore = cosineSimilarity(liveVec, storedVec);
    storedVec.fill(0);

    const matched = similarityScore >= threshold;
    if (!matched) {
      appendAudit(
        'BIOMETRIC_VERIFY',
        user.uid,
        user.role,
        `elections/${electionId}`,
        'DENIED',
        `Cosine similarity ${similarityScore.toFixed(3)} < ${threshold.toFixed(2)}`
      );
      saveStore();
      res.json({ matched: false, similarityScore, threshold });
      return;
    }

    const verificationToken = signToken(
      {
        uid: user.uid,
        electionId,
        similarityScore: Number(similarityScore.toFixed(4)),
        type: 'ballot_unlock',
      },
      180
    );

    appendAudit(
      'BIOMETRIC_VERIFY',
      user.uid,
      user.role,
      `elections/${electionId}`,
      'SUCCESS',
      `Verified cosine ${similarityScore.toFixed(3)} >= ${threshold.toFixed(2)}`
    );
    saveStore();

    res.json({ matched: true, similarityScore, threshold, verificationToken });
  });

  // -------------------------------------------------------------------------
  // Elections, Ballots & Receipts
  // -------------------------------------------------------------------------
  app.get('/api/elections', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const isAdmin = user.role === 'ADMIN';

    const elections = Object.values(store.elections)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((elec) => {
        const userVote = store.votes[`${elec.electionId}_${user.uid}`];
        const hideTallies = !isAdmin && elec.status === 'ACTIVE';
        return {
          electionId: elec.electionId,
          title: elec.title,
          description: elec.description,
          status: elec.status,
          startAt: elec.startAt,
          endAt: elec.endAt,
          eligibleVoterCount: elec.eligibleVoterCount,
          totalVotes: elec.totalVotes,
          candidates: elec.candidates
            .slice()
            .sort((a, b) => a.positionOrder - b.positionOrder)
            .map((c) => ({
              ...c,
              voteCount: hideTallies ? 0 : c.voteCount,
            })),
          hasVoted: Boolean(userVote),
          receipt: userVote
            ? {
                electionId: userVote.electionId,
                electionTitle: userVote.electionTitle,
                receiptCode: userVote.receiptCode,
                castAtIso: userVote.castAtIso,
                verificationHash: userVote.verificationHash,
              }
            : null,
        };
      });

    res.json({ elections, vivaDemoResetEnabled: store.vivaDemoResetEnabled });
  });

  app.post('/api/votes/cast', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const electionId = String(req.body?.electionId ?? '');
    const candidateId = String(req.body?.candidateId ?? '');
    const verificationToken = String(req.body?.verificationToken ?? '');

    if (user.role !== 'VOTER' && !store.vivaDemoResetEnabled) {
      res.status(403).json({ error: 'Only verified voters can cast ballots.' });
      return;
    }
    if (!user.isFaceEnrolled) {
      res.status(403).json({ error: 'Complete face enrollment before casting a ballot.' });
      return;
    }

    const vClaims = verifyToken<{
      uid: string;
      electionId: string;
      similarityScore: number;
      type?: string;
    }>(verificationToken);

    if (
      !vClaims ||
      vClaims.type !== 'ballot_unlock' ||
      vClaims.uid !== user.uid ||
      vClaims.electionId !== electionId
    ) {
      res.status(403).json({ error: 'Fresh biometric face verification required to cast ballot.' });
      return;
    }

    const election = store.elections[electionId];
    if (!election || election.status !== 'ACTIVE') {
      res.status(400).json({ error: 'Election is not ACTIVE.' });
      return;
    }

    const voteId = `${electionId}_${user.uid}`;
    if (store.votes[voteId]) {
      res.status(409).json({
        error: 'Already voted: deterministic one-vote-per-election lock triggered.',
      });
      return;
    }

    const candidate = election.candidates.find((c) => c.candidateId === candidateId);
    if (!candidate) {
      res.status(404).json({ error: 'Selected candidate not found.' });
      return;
    }

    const randomHex = crypto.randomBytes(4).toString('hex').toUpperCase();
    const receiptCode = `RCPT-${randomHex.slice(0, 4)}-${randomHex.slice(4, 8)}`;
    const castAtIso = fiveMinuteIsoBucket();
    const verificationHash = sha256Hex(`${voteId}:${receiptCode}:${castAtIso}`).slice(0, 24);

    // Atomic state update (analogous to Firestore runTransaction)
    const voteRecord: StoredVote = {
      voteId,
      electionId,
      electionTitle: election.title,
      uid: user.uid,
      candidateId,
      receiptCode,
      castAtIso,
      verificationHash,
      biometricMatchBucket: vClaims.similarityScore >= 0.88 ? 'HIGH' : 'STANDARD',
      similarityScore: vClaims.similarityScore,
      votedAt: new Date().toISOString(),
    };

    store.votes[voteId] = voteRecord;
    election.totalVotes += 1;
    candidate.voteCount += 1;

    appendAudit(
      'BALLOT_CAST',
      user.uid,
      user.role,
      `votes/${voteId}`,
      'SUCCESS',
      `Atomic ballot recorded (receipt ${receiptCode}; choice redacted)`
    );
    saveStore();

    res.status(201).json({
      receipt: {
        electionId,
        electionTitle: election.title,
        receiptCode,
        castAtIso,
        verificationHash,
      },
    });
  });

  // -------------------------------------------------------------------------
  // Admin Election & Candidate Management
  // -------------------------------------------------------------------------
  app.post('/api/admin/elections', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const durationHours = Math.max(1, Number(req.body?.durationHours ?? 24));

    if (title.length < 4) {
      res.status(400).json({ error: 'Election title must be at least 4 characters.' });
      return;
    }

    const electionId = `elec_${crypto.randomBytes(5).toString('hex')}`;
    const now = Date.now();
    store.elections[electionId] = {
      electionId,
      title,
      description,
      status: 'DRAFT',
      startAt: new Date(now).toISOString(),
      endAt: new Date(now + durationHours * 3_600_000).toISOString(),
      eligibleVoterCount: 500,
      totalVotes: 0,
      createdBy: req.user!.uid,
      createdAt: new Date(now).toISOString(),
      candidates: [],
    };
    appendAudit('ELECTION_CREATED', req.user!.uid, 'ADMIN', `elections/${electionId}`, 'SUCCESS', title);
    saveStore();
    res.status(201).json({ electionId });
  });

  app.post(
    '/api/admin/elections/:electionId/candidates',
    requireAuth,
    requireAdmin,
    (req: AuthedRequest, res) => {
      const electionId = String(req.params.electionId ?? '');
      const election = store.elections[electionId];
      if (!election) {
        res.status(404).json({ error: 'Election not found.' });
        return;
      }
      if (election.status !== 'DRAFT') {
        res.status(400).json({ error: 'Candidates can only be edited while election is DRAFT.' });
        return;
      }

      const name = String(req.body?.name ?? '').trim();
      const partyOrSymbol = String(req.body?.partyOrSymbol ?? '').trim();
      const manifestoBio = String(req.body?.manifestoBio ?? '').trim();
      const candidateId = req.body?.candidateId ? String(req.body.candidateId) : null;

      if (name.length < 2 || !partyOrSymbol) {
        res.status(400).json({ error: 'Candidate name and party/symbol are required.' });
        return;
      }

      if (candidateId) {
        const existing = election.candidates.find((c) => c.candidateId === candidateId);
        if (!existing) {
          res.status(404).json({ error: 'Candidate not found.' });
          return;
        }
        existing.name = name;
        existing.partyOrSymbol = partyOrSymbol;
        existing.manifestoBio = manifestoBio;
      } else {
        election.candidates.push({
          candidateId: `cand_${crypto.randomBytes(4).toString('hex')}`,
          name,
          partyOrSymbol,
          manifestoBio,
          positionOrder: election.candidates.length + 1,
          voteCount: 0,
        });
      }

      saveStore();
      res.json({ ok: true });
    }
  );

  app.delete(
    '/api/admin/elections/:electionId/candidates/:candidateId',
    requireAuth,
    requireAdmin,
    (req: AuthedRequest, res) => {
      const electionId = String(req.params.electionId ?? '');
      const candidateId = String(req.params.candidateId ?? '');
      const election = store.elections[electionId];
      if (!election || election.status !== 'DRAFT') {
        res.status(400).json({ error: 'Candidate can only be removed while election is DRAFT.' });
        return;
      }
      election.candidates = election.candidates.filter((c) => c.candidateId !== candidateId);
      saveStore();
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/admin/elections/:electionId/status',
    requireAuth,
    requireAdmin,
    (req: AuthedRequest, res) => {
      const electionId = String(req.params.electionId ?? '');
      const election = store.elections[electionId];
      if (!election) {
        res.status(404).json({ error: 'Election not found.' });
        return;
      }
      const target = String(req.body?.status ?? '') as ElectionStatus;
      const valid =
        (election.status === 'DRAFT' && target === 'ACTIVE' && election.candidates.length >= 2) ||
        (election.status === 'ACTIVE' && target === 'CLOSED');
      if (!valid) {
        res.status(400).json({
          error:
            election.status === 'DRAFT' && election.candidates.length < 2
              ? 'Add at least 2 candidates before activating election.'
              : `Invalid status transition ${election.status} -> ${target}`,
        });
        return;
      }
      election.status = target;
      appendAudit(
        'ELECTION_STATUS',
        req.user!.uid,
        'ADMIN',
        `elections/${electionId}`,
        'SUCCESS',
        `Transitioned to ${target}`
      );
      saveStore();
      res.json({ ok: true });
    }
  );

  app.post('/api/admin/seed-sample', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const now = Date.now();
    const electionId = `elec_seed_${Math.floor(now / 1000)}`;
    store.elections[electionId] = {
      electionId,
      title: 'Student Council General Election 2026',
      description:
        'Annual university-wide election for Executive Student Council President and Senate representatives.',
      status: 'ACTIVE',
      startAt: new Date(now).toISOString(),
      endAt: new Date(now + 48 * 3_600_000).toISOString(),
      eligibleVoterCount: 500,
      totalVotes: 0,
      createdBy: req.user!.uid,
      createdAt: new Date(now).toISOString(),
      candidates: [
        {
          candidateId: 'cand_maya',
          name: 'Maya Lin',
          partyOrSymbol: 'Academic Reform Coalition ✦',
          manifestoBio:
            '24/7 engineering lab access, open departmental budgets, and expanded research stipends.',
          positionOrder: 1,
          voteCount: 0,
        },
        {
          candidateId: 'cand_daniel',
          name: 'Daniel Okafor',
          partyOrSymbol: 'Civic Digital Alliance ◈',
          manifestoBio:
            'Campus-wide transit passes, transparent senate voting records, and faster student aid.',
          positionOrder: 2,
          voteCount: 0,
        },
        {
          candidateId: 'cand_priya',
          name: 'Priya Nair',
          partyOrSymbol: 'Sustainability First ❖',
          manifestoBio:
            '100% renewable campus microgrid transition, zero-waste dining halls, and bike-share hubs.',
          positionOrder: 3,
          voteCount: 0,
        },
        {
          candidateId: 'cand_lucas',
          name: 'Lucas Morales',
          partyOrSymbol: 'Independent Campus Voice ▲',
          manifestoBio:
            'Student housing rent caps, peer mental-health hubs, and weekend library extensions.',
          positionOrder: 4,
          voteCount: 0,
        },
      ],
    };
    appendAudit(
      'ELECTION_SEEDED',
      req.user!.uid,
      'ADMIN',
      `elections/${electionId}`,
      'SUCCESS',
      'Seeded Student Council General Election 2026'
    );
    saveStore();
    res.status(201).json({ electionId });
  });

  app.get('/api/admin/audit-logs', requireAuth, requireAdmin, (_req, res) => {
    res.json({ logs: store.auditLogs.slice().reverse().slice(0, 50) });
  });

  // -------------------------------------------------------------------------
  // Viva Demo Reset Utilities
  // -------------------------------------------------------------------------
  app.post('/api/demo/reset-my-vote', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!store.vivaDemoResetEnabled && user.role !== 'ADMIN') {
      res.status(403).json({ error: 'Demo vote reset is disabled in production mode.' });
      return;
    }
    let cleared = 0;
    for (const [voteId, vote] of Object.entries(store.votes)) {
      if (vote.uid === user.uid) {
        const election = store.elections[vote.electionId];
        if (election) {
          election.totalVotes = Math.max(0, election.totalVotes - 1);
          const cand = election.candidates.find((c) => c.candidateId === vote.candidateId);
          if (cand) cand.voteCount = Math.max(0, cand.voteCount - 1);
        }
        delete store.votes[voteId];
        cleared += 1;
      }
    }
    appendAudit('DEMO_VOTE_RESET', user.uid, user.role, `votes/*_${user.uid}`, 'SUCCESS', `Cleared ${cleared} vote(s)`);
    saveStore();
    res.json({ cleared });
  });

  app.post('/api/demo/reset-my-face', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!store.vivaDemoResetEnabled && user.role !== 'ADMIN') {
      res.status(403).json({ error: 'Demo face reset is disabled in production mode.' });
      return;
    }
    if (store.faceTemplates[user.uid]) {
      store.faceTemplates[user.uid].templateStatus = 'RESET_PENDING';
    }
    user.isFaceEnrolled = false;
    user.enrollmentStatus = 'PENDING';
    appendAudit('DEMO_FACE_RESET', user.uid, user.role, `face_templates/${user.uid}`, 'SUCCESS', 'Reset for re-enrollment');
    saveStore();
    res.json({ user: sanitizeUser(user) });
  });

  const httpServer = http.createServer(app);

  // -------------------------------------------------------------------------
  // Vite Middleware (dev) / Static Dist (prod)
  // -------------------------------------------------------------------------
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));
  if (isProd) {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`FaceVote server listening on http://localhost:${PORT}`);
  });
}

startServer();
