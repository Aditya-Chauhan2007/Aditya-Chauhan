import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { onIdTokenChanged, User } from 'firebase/auth';
import { Navbar } from './components/Navbar';
import { HomePage } from './components/HomePage';
import { ConceptWorkspace } from './components/ConceptWorkspace';
import { PreviousYearPapers } from './components/PreviousYearPapers';
import { QuestionPractice } from './components/QuestionPractice';
import { AuthModal } from './components/AuthModal';
import { FEATURED_TOPICS } from './data/featuredTopics';
import {
  ConceptBundle,
  normalizeExamTrack,
  PracticeQuestion,
  PreviousYearPaper,
  StudyLevel,
  WorkspaceTab,
} from './types/concept';
import {
  auth,
  deletePyqAttempt,
  deleteSavedTopic,
  ensureUserProfile,
  PyqAttemptRecord,
  SavedTopicRecord,
  savePyqAttempt,
  saveSearchedTopic,
  signOutUser,
  subscribeUserPyqAttempts,
  subscribeUserTopics,
  updateSavedTopicQuestions,
  updateUserPreferredLevel,
  UserProfileDoc,
} from './firebase';

export default function App() {
  const [activeView, setActiveView] = useState<'home' | 'workspace' | 'papers'>('home');
  const [activeConcept, setActiveConcept] = useState<ConceptBundle>(FEATURED_TOPICS[0]);
  const [activePaper, setActivePaper] = useState<PreviousYearPaper | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Firebase Auth & Firestore state
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [verifiedUid, setVerifiedUid] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileDoc | null>(null);
  const [savedTopics, setSavedTopics] = useState<SavedTopicRecord[]>([]);
  const [pyqAttempts, setPyqAttempts] = useState<PyqAttemptRecord[]>([]);
  const [preferredLevel, setPreferredLevel] = useState<StudyLevel>('JEE Main');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingSearch, setPendingSearch] = useState<{
    topic: string;
    level: StudyLevel;
    subject?: string;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const isVerifiedUser = Boolean(currentUser && currentUser.emailVerified && verifiedUid === currentUser.uid);

  // Subscribe to Firebase Auth & ID token changes
  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      setCurrentUser(user);
      setAuthReady(true);

      if (user && user.emailVerified) {
        try {
          const profile = await ensureUserProfile(user, 'JEE Main');
          setUserProfile(profile);
          setPreferredLevel(profile.preferredLevel || 'JEE Main');
          setVerifiedUid(user.uid);
        } catch (err) {
          console.error('Failed to load user profile:', err);
          setVerifiedUid(null);
        }
      } else {
        setUserProfile(null);
        setSavedTopics([]);
        setPyqAttempts([]);
        setVerifiedUid(null);
      }
    });

    return () => unsubscribe();
  }, []);

  // Attach Firestore listeners ONLY when auth & token refresh & profile sync are complete
  useEffect(() => {
    if (!authReady || !verifiedUid) {
      setSavedTopics([]);
      setPyqAttempts([]);
      return;
    }

    const unsubscribeTopics = subscribeUserTopics(
      verifiedUid,
      (topics) => {
        setSavedTopics(topics);
      },
      (err) => {
        setSearchError(err.message);
      }
    );

    const unsubscribeAttempts = subscribeUserPyqAttempts(
      verifiedUid,
      (attempts) => {
        setPyqAttempts(attempts);
      },
      (err) => {
        console.error('PYQ attempts listener error:', err.message);
      }
    );

    return () => {
      unsubscribeTopics();
      unsubscribeAttempts();
    };
  }, [authReady, verifiedUid]);

  const executeTopicSearch = useCallback(
    async (topic: string, level: StudyLevel, activeUser: User | null, subject?: string) => {
      if (!activeUser || !activeUser.emailVerified) {
        setPendingSearch({ topic, level, subject });
        setAuthModalOpen(true);
        return;
      }

      setIsSearching(true);
      setSearchError(null);

      const cleanSubject = subject && subject !== 'All Subjects' ? subject : undefined;

      // Check if user already saved this exact topic+level(+subject) in Firestore
      const normalized = topic.trim().toLowerCase();
      const existingSaved = savedTopics.find(
        (item) =>
          item.topic.toLowerCase() === normalized &&
          item.level === level &&
          (!cleanSubject || item.subject === cleanSubject)
      );
      if (existingSaved) {
        setActiveConcept(existingSaved);
        setActiveTab('overview');
        setActiveView('workspace');
        setIsSearching(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // Also check featured starter topics
      const featuredMatch = FEATURED_TOPICS.find(
        (item) =>
          item.topic.toLowerCase() === normalized &&
          item.level === level &&
          (!cleanSubject || item.subject === cleanSubject)
      );

      try {
        let bundle: ConceptBundle;
        if (featuredMatch) {
          bundle = featuredMatch;
        } else {
          const response = await fetch('/api/explain', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic, level, subject: cleanSubject }),
          });

          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.error || 'Could not generate explanation for this topic.');
          }
          bundle = data as ConceptBundle;
        }

        // Show workspace immediately without waiting on Firestore persistence
        setActiveConcept(bundle);
        setActiveTab('overview');
        setActiveView('workspace');
        setIsSearching(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });

        // Persist user profile + searched topic in Firestore asynchronously
        void (async () => {
          try {
            if (!userProfile) {
              await ensureUserProfile(activeUser, level);
            }
            const saved = await saveSearchedTopic(activeUser.uid, bundle);
            setActiveConcept((current) =>
              current.topic === bundle.topic && current.level === bundle.level
                ? { ...current, id: saved.id }
                : current
            );
          } catch (saveErr) {
            console.error('Background topic save error:', saveErr);
          }
        })();
      } catch (err) {
        setSearchError(
          err instanceof Error
            ? err.message
            : 'Something went wrong while explaining this topic.'
        );
        setIsSearching(false);
      }
    },
    [savedTopics, userProfile]
  );

  const handleSearchTopic = async (topic: string, level: StudyLevel, subject?: string) => {
    await executeTopicSearch(topic, level, currentUser, subject);
  };

  const handleOpenAuth = (pendingTopic?: string) => {
    if (pendingTopic) {
      setPendingSearch({ topic: pendingTopic, level: preferredLevel });
    }
    setAuthModalOpen(true);
  };

  const handleAuthVerified = async () => {
    setAuthModalOpen(false);
    const verifiedUser = auth.currentUser;
    if (verifiedUser && verifiedUser.emailVerified) {
      setCurrentUser(verifiedUser);
      try {
        const profile = await ensureUserProfile(verifiedUser, preferredLevel);
        setUserProfile(profile);
        setPreferredLevel(profile.preferredLevel || preferredLevel);
        setVerifiedUid(verifiedUser.uid);
      } catch (err) {
        console.error('Profile sync error:', err);
        setSearchError('Could not sync your profile. Please try refreshing or signing in again.');
        return;
      }

      if (pendingSearch) {
        const queued = pendingSearch;
        setPendingSearch(null);
        await executeTopicSearch(queued.topic, queued.level, verifiedUser, queued.subject);
      }
    }
  };

  const handleChangePreferredLevel = async (level: StudyLevel) => {
    setPreferredLevel(level);
    if (currentUser && currentUser.emailVerified) {
      try {
        await updateUserPreferredLevel(currentUser.uid, level);
      } catch (err) {
        console.error('Failed to update study level preference:', err);
      }
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setActiveView('home');
    setPendingSearch(null);
    setSearchError(null);
  };

  const handleNavigateHome = () => {
    setActiveView('home');
    setActivePaper(null);
    setSearchError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickJumpTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setActivePaper(null);
    setActiveView('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPapers = () => {
    setActivePaper(null);
    setActiveView('papers');
    setSearchError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSolvePaper = (paper: PreviousYearPaper) => {
    setActivePaper(paper);
    setActiveView('papers');
    setSearchError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenFeatured = (bundle: ConceptBundle, tab: WorkspaceTab = 'overview') => {
    setActiveConcept(bundle);
    setActivePaper(null);
    setActiveTab(tab);
    setActiveView('workspace');
    setSearchError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAppendQuestions = async (newQuestions: PracticeQuestion[]) => {
    const updatedQuestions = [...activeConcept.questions, ...newQuestions];
    setActiveConcept((prev) => ({
      ...prev,
      questions: updatedQuestions,
    }));
    if (currentUser && currentUser.emailVerified) {
      try {
        await updateSavedTopicQuestions(currentUser.uid, activeConcept.id, updatedQuestions);
      } catch (err) {
        console.error('Could not sync extra questions to Firestore:', err);
      }
    }
  };

  const handleSavePyqAttempt = async (
    attempt: Omit<PyqAttemptRecord, 'id' | 'ownerUid' | 'createdAtMs'>
  ) => {
    if (!currentUser || !currentUser.emailVerified) return;
    await savePyqAttempt(currentUser.uid, attempt);
  };

  const handleDeletePyqAttempt = async (attemptId: string) => {
    if (!currentUser || !currentUser.emailVerified) return;
    await deletePyqAttempt(currentUser.uid, attemptId);
  };

  const handleDeleteSavedTopic = async (topicId: string) => {
    if (!currentUser || !currentUser.emailVerified) return;
    await deleteSavedTopic(currentUser.uid, topicId);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <Navbar
        activeView={activeView}
        activeTab={activeTab}
        userDisplayName={
          userProfile?.displayName || currentUser?.displayName || currentUser?.email || null
        }
        userEmail={currentUser?.email || null}
        savedCount={savedTopics.length}
        isVerifiedUser={isVerifiedUser}
        onNavigateHome={handleNavigateHome}
        onQuickJumpTab={handleQuickJumpTab}
        onOpenPapers={handleOpenPapers}
        onOpenAuth={() => handleOpenAuth()}
        onSignOut={handleSignOut}
      />

      <div className="flex-1">
        {activeView === 'home' ? (
          <HomePage
            searchInputRef={searchInputRef}
            isAuthenticated={isVerifiedUser}
            authLoading={!authReady}
            preferredLevel={preferredLevel}
            onChangePreferredLevel={handleChangePreferredLevel}
            onOpenAuth={handleOpenAuth}
            onSearchTopic={handleSearchTopic}
            onOpenFeatured={handleOpenFeatured}
            onOpenPapers={handleOpenPapers}
            onSolvePaper={handleSolvePaper}
            onDeleteSavedTopic={handleDeleteSavedTopic}
            isSearching={isSearching}
            searchError={searchError}
            savedTopics={savedTopics}
          />
        ) : activeView === 'papers' ? (
          activePaper ? (
            <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
              <div className="space-y-3 border-b border-slate-200 pb-5">
                <button
                  type="button"
                  onClick={() => setActivePaper(null)}
                  className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>All Past Papers</span>
                </button>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{activePaper.exam}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{activePaper.year}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activePaper.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activePaper.shiftOrPaper}</span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  {activePaper.title}
                </h1>
              </div>

              <QuestionPractice
                concept={activeConcept}
                activePaper={activePaper}
                isAuthenticated={isVerifiedUser}
                onAppendQuestions={handleAppendQuestions}
                onSavePyqAttempt={handleSavePyqAttempt}
                onOpenAuth={() => handleOpenAuth()}
              />
            </main>
          ) : (
            <PreviousYearPapers
              initialExam={normalizeExamTrack(preferredLevel)}
              isAuthenticated={isVerifiedUser}
              pyqAttempts={pyqAttempts}
              onBackHome={handleNavigateHome}
              onOpenPaper={handleSolvePaper}
              onDeleteAttempt={handleDeletePyqAttempt}
            />
          )
        ) : (
          <ConceptWorkspace
            concept={activeConcept}
            activeTab={activeTab}
            isAuthenticated={isVerifiedUser}
            onOpenAuth={handleOpenAuth}
            onChangeTab={setActiveTab}
            onBackHome={handleNavigateHome}
            onSearchTopic={handleSearchTopic}
            isSearching={isSearching}
            searchError={searchError}
            onAppendQuestions={handleAppendQuestions}
            onSavePyqAttempt={handleSavePyqAttempt}
            onOpenPapers={handleOpenPapers}
          />
        )}
      </div>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingSearch(null);
        }}
        currentUser={currentUser}
        pendingTopic={pendingSearch?.topic ?? null}
        onAuthVerified={handleAuthVerified}
      />

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-4 py-6 sm:px-6 text-xs text-slate-500">
          <p>Clarify · Interactive AI Concept Explainer</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={handleNavigateHome}
              className="hover:text-slate-900 transition-colors"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleQuickJumpTab('image')}
              className="hover:text-slate-900 transition-colors"
            >
              Image Explainer
            </button>
            <button
              type="button"
              onClick={() => handleQuickJumpTab('video')}
              className="hover:text-slate-900 transition-colors"
            >
              AI Video
            </button>
            <button
              type="button"
              onClick={() => handleQuickJumpTab('practice')}
              className="hover:text-slate-900 transition-colors"
            >
              Practice
            </button>
            <button
              type="button"
              onClick={handleOpenPapers}
              className="hover:text-slate-900 transition-colors"
            >
              Past Papers
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
