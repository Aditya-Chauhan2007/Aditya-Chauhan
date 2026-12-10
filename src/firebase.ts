import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  CompetitionTrack,
  ConceptBundle,
  MockDifficulty,
  MockSourceMix,
  MockTestBundle,
  NoteSourceType,
  PracticeQuestion,
  QuestionAnswerMode,
  StudyLevel,
  StudyNoteBundle,
} from './types/concept';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  preferredLevel: StudyLevel;
  searchCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SavedTopicRecord extends ConceptBundle {
  ownerUid: string;
  updatedAtMs?: number;
}

export interface PyqAttemptRecord {
  id: string;
  ownerUid: string;
  paperTitle: string;
  exam: CompetitionTrack;
  subject: string;
  year: string;
  score: string;
  maxScore: number;
  correct: number;
  wrong: number;
  total: number;
  elapsedSec: number;
  createdAtMs?: number;
}

export interface SavedStudyNoteRecord extends StudyNoteBundle {
  ownerUid: string;
  updatedAtMs?: number;
}

export interface SavedMockTestRecord extends MockTestBundle {
  ownerUid: string;
  createdAtMs?: number;
}

function clampStr(val: string | undefined, fallback: string, maxLen: number): string {
  const cleaned = (val ?? '').trim();
  if (!cleaned) return fallback.slice(0, maxLen);
  return cleaned.slice(0, maxLen);
}

export function makeValidTopicDocId(topic: string, level: StudyLevel): string {
  const slug = `${topic}-${level}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110);
  return slug || `topic-${Date.now()}`;
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const displayName = clampStr(name, email.split('@')[0] || 'Student', 80);
  await updateProfile(cred.user, { displayName });
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureFreshVerifiedToken(user: User): Promise<void> {
  if (!user.emailVerified) {
    await user.reload();
  }
  const tokenResult = await user.getIdTokenResult();
  if (!tokenResult.claims.email_verified) {
    await user.getIdToken(true);
  }
}

const pendingProfileEnsures = new Map<string, Promise<UserProfileDoc>>();

export async function ensureUserProfile(
  user: User,
  preferredLevel: StudyLevel = 'JEE Main'
): Promise<UserProfileDoc> {
  const existingPromise = pendingProfileEnsures.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    try {
      await ensureFreshVerifiedToken(user);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        return snap.data() as UserProfileDoc;
      }

      const displayName = clampStr(
        user.displayName || user.email?.split('@')[0],
        'Student',
        80
      );
      const email = clampStr(user.email || '', 'student@clarify.app', 254);

      const payload = {
        uid: user.uid,
        displayName,
        email,
        preferredLevel,
        searchCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(userRef, payload);
      return {
        uid: user.uid,
        displayName,
        email,
        preferredLevel,
        searchCount: 0,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    } finally {
      pendingProfileEnsures.delete(user.uid);
    }
  })();

  pendingProfileEnsures.set(user.uid, task);
  return task;
}

export async function updateUserPreferredLevel(
  uid: string,
  preferredLevel: StudyLevel
): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      preferredLevel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

function sanitizeBundleForFirestore(
  uid: string,
  topicId: string,
  bundle: ConceptBundle
) {
  const validLevels: StudyLevel[] = [
    'JEE Main',
    'NEET',
    'UPSC CSE',
    'GATE',
    'SSC / Banking',
    'Olympiad',
    'Foundation',
    'JEE / STEM',
    'NEET / Bio',
    'Aptitude / GS',
    'Beginner',
    'High School',
    'Undergraduate',
  ];
  const level: StudyLevel = validLevels.includes(bundle.level)
    ? bundle.level
    : 'JEE Main';

  const layoutTypes = ['flow', 'cycle', 'layers', 'radial'] as const;
  const layoutType = layoutTypes.includes(bundle.diagram?.layoutType)
    ? bundle.diagram.layoutType
    : 'flow';

  const subject = clampStr(bundle.subject, '', 60);

  return {
    id: topicId,
    ownerUid: uid,
    topic: clampStr(bundle.topic, 'Concept', 140),
    category: clampStr(bundle.category, 'General', 60),
    ...(subject ? { subject } : {}),
    level,
    studyMinutes: Math.min(60, Math.max(1, Math.round(bundle.studyMinutes || 5))),
    examFocus: clampStr(bundle.examFocus, `${level} High-Yield Concept`, 140),
    tagline: clampStr(bundle.tagline, 'Interactive concept explanation.', 320),
    summary: clampStr(bundle.summary, 'Concept summary.', 2400),
    analogyTitle: clampStr(bundle.analogyTitle, 'Everyday Analogy', 140),
    analogy: clampStr(bundle.analogy, 'Think of this concept in everyday life.', 1400),
    shortcutMethod: clampStr(
      bundle.shortcutMethod,
      'Check limiting cases, units, and boundary values first to eliminate wrong choices quickly.',
      1000
    ),
    commonTrap: clampStr(
      bundle.commonTrap,
      'Watch sign conventions, unit conversions, and boundary edge cases before locking your option.',
      1000
    ),
    coreFormulaLabel: clampStr(bundle.coreFormulaLabel, 'Core Principle', 120),
    coreFormula: clampStr(bundle.coreFormula, 'Cause → Effect', 300),
    stages: (bundle.stages ?? []).slice(0, 8),
    keyTerms: (bundle.keyTerms ?? []).slice(0, 12),
    diagram: {
      title: clampStr(bundle.diagram?.title, `${bundle.topic} Diagram`, 160),
      subtitle: clampStr(bundle.diagram?.subtitle, 'Interactive diagram.', 300),
      layoutType,
      legendNote: clampStr(bundle.diagram?.legendNote, 'Click any node to inspect.', 300),
      nodes: (bundle.diagram?.nodes ?? []).slice(0, 12),
      connections: (bundle.diagram?.connections ?? []).slice(0, 24),
    },
    videoScenes: (bundle.videoScenes ?? []).slice(0, 8),
    questions: (bundle.questions ?? []).slice(0, 40),
  };
}

export async function saveSearchedTopic(
  uid: string,
  bundle: ConceptBundle
): Promise<SavedTopicRecord> {
  const topicId = makeValidTopicDocId(bundle.topic, bundle.level);
  const topicPath = `users/${uid}/topics/${topicId}`;
  const topicRef = doc(db, 'users', uid, 'topics', topicId);
  const userRef = doc(db, 'users', uid);

  try {
    const existingSnap = await getDoc(topicRef);
    const sanitized = sanitizeBundleForFirestore(uid, topicId, bundle);

    const batch = writeBatch(db);
    if (existingSnap.exists()) {
      batch.update(topicRef, {
        topic: sanitized.topic,
        category: sanitized.category,
        ...(sanitized.subject ? { subject: sanitized.subject } : {}),
        level: sanitized.level,
        studyMinutes: sanitized.studyMinutes,
        examFocus: sanitized.examFocus,
        tagline: sanitized.tagline,
        summary: sanitized.summary,
        analogyTitle: sanitized.analogyTitle,
        analogy: sanitized.analogy,
        shortcutMethod: sanitized.shortcutMethod,
        commonTrap: sanitized.commonTrap,
        coreFormulaLabel: sanitized.coreFormulaLabel,
        coreFormula: sanitized.coreFormula,
        stages: sanitized.stages,
        keyTerms: sanitized.keyTerms,
        diagram: sanitized.diagram,
        videoScenes: sanitized.videoScenes,
        questions: sanitized.questions,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(topicRef, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(userRef, {
      searchCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      ...bundle,
      id: topicId,
      ownerUid: uid,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, topicPath);
  }
}

export async function updateSavedTopicQuestions(
  uid: string,
  topicId: string,
  questions: PracticeQuestion[]
): Promise<void> {
  const topicPath = `users/${uid}/topics/${topicId}`;
  try {
    const topicRef = doc(db, 'users', uid, 'topics', topicId);
    const snap = await getDoc(topicRef);
    if (!snap.exists()) return;
    await updateDoc(topicRef, {
      questions: questions.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, topicPath);
  }
}

export async function deleteSavedTopic(uid: string, topicId: string): Promise<void> {
  const topicPath = `users/${uid}/topics/${topicId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'topics', topicId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, topicPath);
  }
}

export function subscribeUserTopics(
  uid: string,
  onTopics: (topics: SavedTopicRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const topicsPath = `users/${uid}/topics`;
  const q = query(
    collection(db, 'users', uid, 'topics'),
    where('ownerUid', '==', uid)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedTopicRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const updatedAt = data.updatedAt as Timestamp | undefined;
        return {
          ...(data as unknown as SavedTopicRecord),
          id: d.id,
          updatedAtMs: updatedAt?.toMillis ? updatedAt.toMillis() : 0,
        };
      });
      items.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
      onTopics(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, topicsPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function savePyqAttempt(
  uid: string,
  attempt: Omit<PyqAttemptRecord, 'id' | 'ownerUid' | 'createdAtMs'>
): Promise<PyqAttemptRecord> {
  const attemptId = `pyq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const attemptPath = `users/${uid}/pyqAttempts/${attemptId}`;
  try {
    const payload = {
      id: attemptId,
      ownerUid: uid,
      paperTitle: clampStr(attempt.paperTitle, 'Previous Year Paper', 140),
      exam: attempt.exam,
      subject: clampStr(attempt.subject, 'All Subjects', 60),
      year: clampStr(attempt.year, '2024', 16),
      score: clampStr(attempt.score, '0', 20),
      maxScore: Math.max(1, Math.min(1000, Math.round(attempt.maxScore))),
      correct: Math.max(0, Math.min(200, Math.round(attempt.correct))),
      wrong: Math.max(0, Math.min(200, Math.round(attempt.wrong))),
      total: Math.max(1, Math.min(200, Math.round(attempt.total))),
      elapsedSec: Math.max(0, Math.min(86400, Math.round(attempt.elapsedSec))),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'pyqAttempts', attemptId), payload);
    return {
      ...attempt,
      id: attemptId,
      ownerUid: uid,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, attemptPath);
  }
}

export async function deletePyqAttempt(uid: string, attemptId: string): Promise<void> {
  const attemptPath = `users/${uid}/pyqAttempts/${attemptId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'pyqAttempts', attemptId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, attemptPath);
  }
}

export function subscribeUserPyqAttempts(
  uid: string,
  onAttempts: (attempts: PyqAttemptRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/pyqAttempts`;
  const q = query(
    collection(db, 'users', uid, 'pyqAttempts'),
    where('ownerUid', '==', uid),
    limit(25)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PyqAttemptRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const createdAt = data.createdAt as Timestamp | undefined;
        return {
          ...(data as unknown as PyqAttemptRecord),
          id: d.id,
          createdAtMs: createdAt?.toMillis ? createdAt.toMillis() : 0,
        };
      });
      items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onAttempts(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveStudyNote(
  uid: string,
  note: Omit<StudyNoteBundle, 'id'>
): Promise<SavedStudyNoteRecord> {
  const noteId = `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const notePath = `users/${uid}/studyNotes/${noteId}`;
  try {
    const validExams: CompetitionTrack[] = [
      'JEE Main',
      'NEET',
      'UPSC CSE',
      'GATE',
      'SSC / Banking',
      'Olympiad',
    ];
    const validSourceTypes: NoteSourceType[] = ['text', 'photo', 'pdf'];
    const exam: CompetitionTrack = validExams.includes(note.exam) ? note.exam : 'JEE Main';
    const sourceType: NoteSourceType = validSourceTypes.includes(note.sourceType)
      ? note.sourceType
      : 'text';

    const cleanKeyPoints = (note.keyPoints ?? [])
      .map((k) => clampStr(k, '', 300))
      .filter((k) => k.length > 0)
      .slice(0, 12);
    if (cleanKeyPoints.length === 0) {
      cleanKeyPoints.push('Key concept extracted from your uploaded notes.');
    }

    const cleanQuestions = (note.questions ?? []).slice(0, 30);

    const sanitized = {
      id: noteId,
      ownerUid: uid,
      title: clampStr(note.title, 'Study Notes', 140),
      sourceType,
      exam,
      subject: clampStr(note.subject, 'All Subjects', 60),
      summary: clampStr(note.summary, 'Summary generated from your notes.', 2400),
      keyPoints: cleanKeyPoints,
      extractedText: clampStr(note.extractedText, note.summary || 'Uploaded study notes.', 8000),
      questions: cleanQuestions,
    };

    await setDoc(doc(db, 'users', uid, 'studyNotes', noteId), {
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...sanitized,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, notePath);
  }
}

export async function updateStudyNoteQuestions(
  uid: string,
  noteId: string,
  questions: PracticeQuestion[]
): Promise<void> {
  const notePath = `users/${uid}/studyNotes/${noteId}`;
  try {
    const noteRef = doc(db, 'users', uid, 'studyNotes', noteId);
    const snap = await getDoc(noteRef);
    if (!snap.exists()) return;
    await updateDoc(noteRef, {
      questions: questions.slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, notePath);
  }
}

export async function deleteStudyNote(uid: string, noteId: string): Promise<void> {
  const notePath = `users/${uid}/studyNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studyNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, notePath);
  }
}

export function subscribeUserStudyNotes(
  uid: string,
  onNotes: (notes: SavedStudyNoteRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/studyNotes`;
  const q = query(
    collection(db, 'users', uid, 'studyNotes'),
    where('ownerUid', '==', uid),
    limit(25)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedStudyNoteRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const updatedAt = data.updatedAt as Timestamp | undefined;
        return {
          ...(data as unknown as SavedStudyNoteRecord),
          id: d.id,
          updatedAtMs: updatedAt?.toMillis ? updatedAt.toMillis() : 0,
        };
      });
      items.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
      onNotes(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveMockTest(
  uid: string,
  mockTest: Omit<MockTestBundle, 'id'>
): Promise<SavedMockTestRecord> {
  const mockId = `mock-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const mockPath = `users/${uid}/mockTests/${mockId}`;
  try {
    const validExams: CompetitionTrack[] = [
      'JEE Main',
      'NEET',
      'UPSC CSE',
      'GATE',
      'SSC / Banking',
      'Olympiad',
    ];
    const validAnswerModes: QuestionAnswerMode[] = ['single', 'mixed', 'multiple'];
    const validDifficulties: MockDifficulty[] = [
      'Concept Check',
      'Application',
      'Challenge',
      'Mixed',
    ];
    const validSourceMixes: MockSourceMix[] = ['mixed', 'pyq', 'ai'];

    const exam: CompetitionTrack = validExams.includes(mockTest.exam)
      ? mockTest.exam
      : 'JEE Main';
    const answerMode: QuestionAnswerMode = validAnswerModes.includes(mockTest.answerMode)
      ? mockTest.answerMode
      : 'mixed';
    const difficulty: MockDifficulty = validDifficulties.includes(mockTest.difficulty)
      ? mockTest.difficulty
      : 'Mixed';
    const sourceMix: MockSourceMix = validSourceMixes.includes(mockTest.sourceMix)
      ? mockTest.sourceMix
      : 'mixed';

    const durationMinutes = Math.max(
      5,
      Math.min(180, Math.round(Number(mockTest.durationMinutes) || 15))
    );
    const positiveMarks = Math.max(
      1,
      Math.min(10, Number(mockTest.positiveMarks) || 4)
    );
    const negativeMarks = Math.max(
      0,
      Math.min(5, Number(mockTest.negativeMarks ?? 1))
    );
    const topicFocus = clampStr(mockTest.topicFocus, '', 140);
    const cleanQuestions = (mockTest.questions ?? []).slice(0, 30);

    const sanitized: Omit<SavedMockTestRecord, 'createdAtMs'> = {
      id: mockId,
      ownerUid: uid,
      title: clampStr(mockTest.title, `${exam} Custom Mock Test`, 140),
      exam,
      subject: clampStr(mockTest.subject, 'All Subjects', 60),
      durationMinutes,
      answerMode,
      difficulty,
      sourceMix,
      positiveMarks,
      negativeMarks,
      ...(topicFocus ? { topicFocus } : {}),
      questions: cleanQuestions,
    };

    await setDoc(doc(db, 'users', uid, 'mockTests', mockId), {
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...sanitized,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, mockPath);
  }
}

export async function deleteMockTest(uid: string, mockId: string): Promise<void> {
  const mockPath = `users/${uid}/mockTests/${mockId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'mockTests', mockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, mockPath);
  }
}

export function subscribeUserMockTests(
  uid: string,
  onMockTests: (mocks: SavedMockTestRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/mockTests`;
  const q = query(
    collection(db, 'users', uid, 'mockTests'),
    where('ownerUid', '==', uid),
    limit(25)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedMockTestRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const createdAt = data.createdAt as Timestamp | undefined;
        return {
          ...(data as unknown as SavedMockTestRecord),
          id: d.id,
          createdAtMs: createdAt?.toMillis ? createdAt.toMillis() : 0,
        };
      });
      items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onMockTests(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}


