import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Image as ImageIcon,
  Loader2,
  Lock,
  PlayCircle,
  Search,
  Trash2,
} from 'lucide-react';
import { ConceptBundle, StudyLevel, WorkspaceTab } from '../types/concept';
import { FEATURED_TOPICS, HERO_ILLUSTRATION } from '../data/featuredTopics';
import { SavedTopicRecord } from '../firebase';

interface HomePageProps {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  isAuthenticated: boolean;
  authLoading: boolean;
  preferredLevel: StudyLevel;
  onChangePreferredLevel: (level: StudyLevel) => void;
  onOpenAuth: (pendingTopic?: string) => void;
  onSearchTopic: (topic: string, level: StudyLevel) => Promise<void>;
  onOpenFeatured: (bundle: ConceptBundle, tab?: WorkspaceTab) => void;
  onDeleteSavedTopic: (topicId: string) => Promise<void>;
  isSearching: boolean;
  searchError: string | null;
  savedTopics: SavedTopicRecord[];
}

const SUGGESTED_TOPICS = [
  'Fourier Transform',
  'CRISPR Gene Editing',
  'Quantum Entanglement',
  'Supply & Demand',
  'Transformer Attention',
  'Black Holes',
];

const STUDY_CAPABILITIES = [
  {
    index: '01.',
    title: 'Clear Concept Breakdown',
    description: 'Structured explanations, everyday analogies, and step-by-step mental models tailored to your grade level.',
    icon: BookOpen,
  },
  {
    index: '02.',
    title: 'Image Explainer',
    description: 'Interactive labeled diagrams and visual plates where every component can be clicked and inspected.',
    icon: ImageIcon,
  },
  {
    index: '03.',
    title: 'AI Video Explainer',
    description: 'Animated multi-chapter motion graphics synchronized with clear spoken Gemini voiceover and captions.',
    icon: PlayCircle,
  },
  {
    index: '04.',
    title: 'Question Practice',
    description: 'Concept checks, applied scenarios, hints, and instant explanations with unlimited extra questions.',
    icon: ClipboardCheck,
  },
];

export const HomePage: React.FC<HomePageProps> = ({
  searchInputRef,
  isAuthenticated,
  authLoading,
  preferredLevel,
  onChangePreferredLevel,
  onOpenAuth,
  onSearchTopic,
  onOpenFeatured,
  onDeleteSavedTopic,
  isSearching,
  searchError,
  savedTopics,
}) => {
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<StudyLevel>(preferredLevel);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [failedCards, setFailedCards] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    setLevel(preferredLevel);
  }, [preferredLevel]);

  // Press "/" or Cmd/Ctrl+K anywhere on Home to focus topic search immediately
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if ((e.key === '/' && !isTyping) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchInputRef]);

  const trimmedQuery = query.trim().toLowerCase();
  const instantSavedMatches = trimmedQuery
    ? savedTopics.filter((item) => item.topic.toLowerCase().includes(trimmedQuery)).slice(0, 3)
    : [];
  const instantFeaturedMatches = trimmedQuery
    ? FEATURED_TOPICS.filter((item) => item.topic.toLowerCase().includes(trimmedQuery)).slice(0, 2)
    : [];
  const instantSuggestedMatches = trimmedQuery
    ? SUGGESTED_TOPICS.filter(
        (name) =>
          name.toLowerCase().includes(trimmedQuery) &&
          !instantSavedMatches.some((s) => s.topic.toLowerCase() === name.toLowerCase()) &&
          !instantFeaturedMatches.some((f) => f.topic.toLowerCase() === name.toLowerCase())
      ).slice(0, 3)
    : [];
  const hasInstantDropdown =
    searchFocused &&
    trimmedQuery.length > 0 &&
    (instantSavedMatches.length > 0 ||
      instantFeaturedMatches.length > 0 ||
      instantSuggestedMatches.length > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || isSearching) return;
    setSearchFocused(false);
    if (!isAuthenticated) {
      onOpenAuth(trimmed);
      return;
    }
    await onSearchTopic(trimmed, level);
  };

  const handleQuickTopic = async (topicName: string) => {
    setQuery(topicName);
    setSearchFocused(false);
    if (!isAuthenticated) {
      onOpenAuth(topicName);
      return;
    }
    await onSearchTopic(topicName, level);
  };

  const handleLevelClick = (lvl: StudyLevel) => {
    setLevel(lvl);
    onChangePreferredLevel(lvl);
  };

  const handleDelete = async (topicId: string) => {
    setDeletingId(topicId);
    try {
      await onDeleteSavedTopic(topicId);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 space-y-16">
      {/* Hero Split */}
      <section className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between space-y-7">
          <div className="space-y-4">
            <p className="text-xs font-medium text-slate-500">
              Interactive Study Studio · Visuals, Video &amp; Practice
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance] max-w-2xl">
              Understand any concept in minutes
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Search any topic across science, math, coding, or economics. Explore interactive concept diagrams, watch narrated AI explainer videos, and test yourself with practice questions.
            </p>
          </div>

          {/* Primary Student Topic Search Box */}
          <div className="space-y-4">
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setSearchFocused(true);
                    }}
                    placeholder={
                      isAuthenticated
                        ? 'Search any topic (press / to focus)…'
                        : 'Enter a topic, then sign in to explain & save…'
                    }
                    aria-label="Search a concept or topic"
                    className="w-full rounded-xl border border-slate-300 bg-white pl-11 pr-4 py-3.5 text-base text-slate-900 placeholder:text-slate-400 shadow-xs focus:border-sky-600 focus:outline-none min-h-[50px]"
                  />

                  {hasInstantDropdown && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-20 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
                      {instantSavedMatches.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSearchFocused(false);
                            onOpenFeatured(item, 'overview');
                          }}
                          className="w-full flex items-center justify-between px-4 py-2 text-left text-sm hover:bg-slate-50"
                        >
                          <span className="font-medium text-slate-900 truncate">{item.topic}</span>
                          <span className="text-xs text-sky-700 shrink-0 ml-3">Saved · Instant</span>
                        </button>
                      ))}
                      {instantFeaturedMatches.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSearchFocused(false);
                            onOpenFeatured(item, 'overview');
                          }}
                          className="w-full flex items-center justify-between px-4 py-2 text-left text-sm hover:bg-slate-50"
                        >
                          <span className="font-medium text-slate-900 truncate">{item.topic}</span>
                          <span className="text-xs text-emerald-700 shrink-0 ml-3">Featured · Instant</span>
                        </button>
                      ))}
                      {instantSuggestedMatches.map((name) => (
                        <button
                          key={name}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            void handleQuickTopic(name);
                          }}
                          className="w-full flex items-center justify-between px-4 py-2 text-left text-sm hover:bg-slate-50"
                        >
                          <span className="text-slate-800 truncate">{name}</span>
                          <span className="text-xs text-slate-400 shrink-0 ml-3">Explain</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSearching || authLoading || !query.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-6 py-3.5 text-base font-medium text-white hover:bg-sky-700 disabled:opacity-55 transition-colors whitespace-nowrap shrink-0 min-h-[50px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                >
                  {isSearching ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Explaining…</span>
                    </>
                  ) : !isAuthenticated ? (
                    <>
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>Sign In to Search</span>
                    </>
                  ) : (
                    <>
                      <span>Explain Topic</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>

              {!authLoading && !isAuthenticated && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
                  <p className="text-slate-600">
                    Sign in or create a free account to search custom topics and save your personal study library.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenAuth(query.trim() || undefined)}
                    className="font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
                  >
                    Sign In / Sign Up
                  </button>
                </div>
              )}

              {searchError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {searchError}
                </div>
              )}

              {/* Level Selector */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="text-xs font-medium text-slate-500">Study level:</span>
                <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
                  {(['Beginner', 'High School', 'Undergraduate'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => handleLevelClick(lvl)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        level === lvl
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </form>

            {/* Quick Suggested Topics */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-sm">
              <span className="text-xs font-medium text-slate-500">Try searching:</span>
              {SUGGESTED_TOPICS.map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={isSearching}
                  onClick={() => handleQuickTopic(item)}
                  className="text-xs font-medium text-sky-700 hover:text-sky-900 hover:underline underline-offset-4 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Hero Editorial Visual */}
        <div className="lg:col-span-5">
          <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {!heroImgFailed ? (
              <img
                src={HERO_ILLUSTRATION}
                alt="Scientific geometric waveforms, optical prisms, and orbital pathways"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="h-full w-full object-cover lg:h-full"
              />
            ) : (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-sky-50 p-8 text-center">
                <BookOpen className="h-10 w-10 text-sky-600 mb-3" />
                <p className="font-display text-lg font-semibold text-slate-900">
                  Visual Concept Atlas
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Diagrams, narrated video, and active practice for every subject.
                </p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-5 text-white">
              <p className="text-xs text-slate-200">Every topic generates four study tools</p>
              <p className="font-display text-base font-semibold mt-0.5">
                Diagram · Video · Overview · Quiz
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Study Modes Strip */}
      <section aria-label="Study Capabilities" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STUDY_CAPABILITIES.map((cap) => {
          const Icon = cap.icon;
          return (
            <div
              key={cap.title}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                  {cap.index}
                </span>
                <Icon className="h-4 w-4 text-sky-600" aria-hidden="true" />
              </div>
              <h2 className="font-display text-base font-semibold text-slate-900">{cap.title}</h2>
              <p className="text-sm leading-relaxed text-slate-600">{cap.description}</p>
            </div>
          );
        })}
      </section>

      {/* Persisted Firestore Saved Topics */}
      {isAuthenticated && savedTopics.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-slate-200 pb-3">
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Your Saved Topic Library
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {savedTopics.length} synced to account
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {savedTopics.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-2 truncate">
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.level}</span>
                    </div>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Remove ${item.topic} from saved topics`}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
                    >
                      {deletingId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenFeatured(item, 'overview')}
                    className="text-left block"
                  >
                    <h3 className="font-display text-lg font-semibold text-slate-900 hover:text-sky-700 transition-colors">
                      {item.topic}
                    </h3>
                  </button>
                  <p className="text-sm text-slate-600 line-clamp-2">{item.tagline}</p>
                </div>
                <div className="flex items-center gap-3 pt-1 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => onOpenFeatured(item, 'overview')}
                    className="text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
                  >
                    Open
                  </button>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onOpenFeatured(item, 'image')}
                    className="text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    Diagram
                  </button>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onOpenFeatured(item, 'video')}
                    className="text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    Video
                  </button>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onOpenFeatured(item, 'practice')}
                    className="text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    Quiz ({item.questions.length})
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Featured Interactive Topic Library */}
      <section id="featured-library" className="space-y-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
              Featured Interactive Topics
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Jump straight into a complete visual diagram, narrated AI video explainer, and practice set.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {FEATURED_TOPICS.map((topic) => (
            <article
              key={topic.id}
              className="group rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between transition-colors hover:border-slate-300"
            >
              <div>
                <button
                  type="button"
                  onClick={() => onOpenFeatured(topic, 'overview')}
                  className="block w-full aspect-[4/3] bg-slate-100 overflow-hidden text-left focus-visible:outline-2 focus-visible:outline-sky-600"
                >
                  {topic.heroImage && !failedCards[topic.id] ? (
                    <img
                      src={topic.heroImage}
                      alt={`${topic.topic} visual preview`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedCards((prev) => ({ ...prev, [topic.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-sky-50 p-6 text-center">
                      <ImageIcon className="h-8 w-8 text-sky-600 mb-2" />
                      <span className="font-display text-base font-semibold text-slate-900">
                        {topic.topic}
                      </span>
                    </div>
                  )}
                </button>

                <div className="p-5 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{topic.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{topic.studyMinutes} min</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{topic.questions.length} questions</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenFeatured(topic, 'overview')}
                    className="text-left block"
                  >
                    <h3 className="font-display text-xl font-semibold text-slate-900 group-hover:text-sky-700 transition-colors">
                      {topic.topic}
                    </h3>
                  </button>

                  <p className="text-sm leading-relaxed text-slate-600">{topic.tagline}</p>
                </div>
              </div>

              <div className="border-t border-slate-100 px-5 py-3.5 flex items-center justify-between gap-2 bg-slate-50/50">
                <div className="flex items-center gap-3 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => onOpenFeatured(topic, 'image')}
                    className="text-slate-700 hover:text-sky-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    Visuals
                  </button>
                  <span className="text-slate-300" aria-hidden="true">/</span>
                  <button
                    type="button"
                    onClick={() => onOpenFeatured(topic, 'video')}
                    className="text-slate-700 hover:text-sky-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    Video
                  </button>
                  <span className="text-slate-300" aria-hidden="true">/</span>
                  <button
                    type="button"
                    onClick={() => onOpenFeatured(topic, 'practice')}
                    className="text-slate-700 hover:text-sky-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    Practice
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenFeatured(topic, 'overview')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
                >
                  <span>Study</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
};
