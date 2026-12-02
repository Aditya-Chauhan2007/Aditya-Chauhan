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
import { ConceptBundle, PracticeQuestion, StudyLevel } from './types/concept';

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
  preferredLevel: StudyLevel = 'High School'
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
  const validLevels: StudyLevel[] = ['Beginner', 'High School', 'Undergraduate'];
  const level: StudyLevel = validLevels.includes(bundle.level)
    ? bundle.level
    : 'High School';

  const layoutTypes = ['flow', 'cycle', 'layers', 'radial'] as const;
  const layoutType = layoutTypes.includes(bundle.diagram?.layoutType)
    ? bundle.diagram.layoutType
    : 'flow';

  return {
    id: topicId,
    ownerUid: uid,
    topic: clampStr(bundle.topic, 'Concept', 140),
    category: clampStr(bundle.category, 'General', 60),
    level,
    studyMinutes: Math.min(60, Math.max(1, Math.round(bundle.studyMinutes || 5))),
    tagline: clampStr(bundle.tagline, 'Interactive concept explanation.', 320),
    summary: clampStr(bundle.summary, 'Concept summary.', 2400),
    analogyTitle: clampStr(bundle.analogyTitle, 'Everyday Analogy', 140),
    analogy: clampStr(bundle.analogy, 'Think of this concept in everyday life.', 1400),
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
        level: sanitized.level,
        studyMinutes: sanitized.studyMinutes,
        tagline: sanitized.tagline,
        summary: sanitized.summary,
        analogyTitle: sanitized.analogyTitle,
        analogy: sanitized.analogy,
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
