import { useCallback, useEffect, useRef, useState } from 'react';
import { onIdTokenChanged, User } from 'firebase/auth';
import { Navbar } from './components/Navbar';
import { HomePage } from './components/HomePage';
import { ConceptWorkspace } from './components/ConceptWorkspace';
import { AuthModal } from './components/AuthModal';
import { FEATURED_TOPICS } from './data/featuredTopics';
import { ConceptBundle, PracticeQuestion, StudyLevel, WorkspaceTab } from './types/concept';
import {
  auth,
  deleteSavedTopic,
  ensureUserProfile,
  SavedTopicRecord,
  saveSearchedTopic,
  signOutUser,
  subscribeUserTopics,
  updateSavedTopicQuestions,
  updateUserPreferredLevel,
  UserProfileDoc,
} from './firebase';

export default function App() {
  const [activeView, setActiveView] = useState<'home' | 'workspace'>('home');
  const [activeConcept, setActiveConcept] = useState<ConceptBundle>(FEATURED_TOPICS[0]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Firebase Auth & Firestore state
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [verifiedUid, setVerifiedUid] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileDoc | null>(null);
  const [savedTopics, setSavedTopics] = useState<SavedTopicRecord[]>([]);
  const [preferredLevel, setPreferredLevel] = useState<StudyLevel>('High School');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingSearch, setPendingSearch] = useState<{ topic: string; level: StudyLevel } | null>(
    null
  );

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const isVerifiedUser = Boolean(currentUser && currentUser.emailVerified && verifiedUid === currentUser.uid);

  // Subscribe to Firebase Auth & ID token changes
  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      setCurrentUser(user);
      setAuthReady(true);

      if (user && user.emailVerified) {
        try {
          const profile = await ensureUserProfile(user, 'High School');
          setUserProfile(profile);
          setPreferredLevel(profile.preferredLevel || 'High School');
          setVerifiedUid(user.uid);
        } catch (err) {
          console.error('Failed to load user profile:', err);
          setVerifiedUid(null);
        }
      } else {
        setUserProfile(null);
        setSavedTopics([]);
        setVerifiedUid(null);
      }
    });

    return () => unsubscribe();
  }, []);

  // Attach Firestore topics listener ONLY when auth & token refresh & profile sync are complete
  useEffect(() => {
    if (!authReady || !verifiedUid) {
      setSavedTopics([]);
      return;
    }

    const unsubscribe = subscribeUserTopics(
      verifiedUid,
      (topics) => {
        setSavedTopics(topics);
      },
      (err) => {
        setSearchError(err.message);
      }
    );

    return () => unsubscribe();
  }, [authReady, verifiedUid]);

  const executeTopicSearch = useCallback(
    async (topic: string, level: StudyLevel, activeUser: User | null) => {
      if (!activeUser || !activeUser.emailVerified) {
        setPendingSearch({ topic, level });
        setAuthModalOpen(true);
        return;
      }

      setIsSearching(true);
      setSearchError(null);

      // Check if user already saved this exact topic+level in Firestore
      const normalized = topic.trim().toLowerCase();
      const existingSaved = savedTopics.find(
        (item) => item.topic.toLowerCase() === normalized && item.level === level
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
        (item) => item.topic.toLowerCase() === normalized && item.level === level
      );

      try {
        let bundle: ConceptBundle;
        if (featuredMatch) {
          bundle = featuredMatch;
        } else {
          const response = await fetch('/api/explain', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic, level }),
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

  const handleSearchTopic = async (topic: string, level: StudyLevel) => {
    await executeTopicSearch(topic, level, currentUser);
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
        await executeTopicSearch(queued.topic, queued.level, verifiedUser);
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
    setSearchError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickJumpTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setActiveView('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenFeatured = (bundle: ConceptBundle, tab: WorkspaceTab = 'overview') => {
    setActiveConcept(bundle);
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
            onDeleteSavedTopic={handleDeleteSavedTopic}
            isSearching={isSearching}
            searchError={searchError}
            savedTopics={savedTopics}
          />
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
          </div>
        </div>
      </footer>
    </div>
  );
}
