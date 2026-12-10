import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Camera,
  ClipboardCheck,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  NotebookPen,
  PlayCircle,
  Search,
  Trash2,
} from 'lucide-react';
import {
  COMPETITION_TRACKS,
  ConceptBundle,
  EXAM_SUBJECTS,
  normalizeExamTrack,
  NoteSourceType,
  PreviousYearPaper,
  StudyLevel,
  StudyNoteBundle,
  WorkspaceTab,
} from '../types/concept';
import { FEATURED_TOPICS, HERO_ILLUSTRATION } from '../data/featuredTopics';
import { CURATED_PYQ_PAPERS } from '../data/previousYearPapers';
import { PyqAttemptRecord, SavedStudyNoteRecord, SavedTopicRecord } from '../firebase';

interface HomePageProps {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  isAuthenticated: boolean;
  authLoading: boolean;
  preferredLevel: StudyLevel;
  onChangePreferredLevel: (level: StudyLevel) => void;
  onOpenAuth: (pendingTopic?: string, targetTab?: WorkspaceTab) => void;
  onSearchTopic: (
    topic: string,
    level: StudyLevel,
    subject?: string,
    targetTab?: WorkspaceTab
  ) => Promise<void>;
  onOpenFeatured: (bundle: ConceptBundle, tab?: WorkspaceTab) => void;
  onOpenPapers: () => void;
  onOpenNotes: (sourceType?: NoteSourceType, note?: StudyNoteBundle) => void;
  onOpenMockTest: () => void;
  onOpenProgress: () => void;
  onSolvePaper: (paper: PreviousYearPaper) => void;
  onDeleteSavedTopic: (topicId: string) => Promise<void>;
  isSearching: boolean;
  searchError: string | null;
  savedTopics: SavedTopicRecord[];
  savedNotes: SavedStudyNoteRecord[];
  pyqAttempts: PyqAttemptRecord[];
}

const SUGGESTED_TOPICS = [
  'Rotational Inertia',
  'Monetary Policy & RBI',
  'Enzyme Kinetics',
  'Bayes Theorem',
  'Constitutional Amendments',
  'Eigenvalues & Matrices',
];

const STUDY_CAPABILITIES: Array<{
  index: string;
  title: string;
  description: string;
  tab: WorkspaceTab;
  actionLabel: string;
  icon: typeof BookOpen;
}> = [
  {
    index: '01.',
    title: 'Shortcuts & Trap Alerts',
    description: 'High-yield breakdowns tailored for JEE Main, NEET, UPSC CSE, GATE, and SSC with elimination tricks.',
    tab: 'overview',
    actionLabel: 'Open Guide',
    icon: BookOpen,
  },
  {
    index: '02.',
    title: 'Topic in Image Format',
    description: 'Inspectable concept diagrams & visual summary cards ready to download as PNG or SVG.',
    tab: 'image',
    actionLabel: 'Open Image Mode',
    icon: ImageIcon,
  },
  {
    index: '03.',
    title: 'Topic in AI Video Format',
    description: 'Chapter-by-chapter animated explainer boards with Gemini voiceover narration and live captions.',
    tab: 'video',
    actionLabel: 'Watch AI Video',
    icon: PlayCircle,
  },
  {
    index: '04.',
    title: 'Timed Exam Drill (+4 / -1)',
    description: 'Negative-marking MCQ drills (+4/-1 & -1/3) with live pace timer and red wrong-answer review column.',
    tab: 'practice',
    actionLabel: 'Start Drill',
    icon: ClipboardCheck,
  },
];

const EXPLAIN_FORMAT_OPTIONS: Array<{
  id: WorkspaceTab;
  label: string;
  cta: string;
  icon: typeof BookOpen;
}> = [
  { id: 'overview', label: 'Full Guide', cta: 'Explain Topic', icon: BookOpen },
  { id: 'image', label: 'Image', cta: 'Explain in Image', icon: ImageIcon },
  { id: 'video', label: 'Video', cta: 'Explain in Video', icon: PlayCircle },
  { id: 'practice', label: 'Quiz', cta: 'Practice Quiz', icon: ClipboardCheck },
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
  onOpenPapers,
  onOpenNotes,
  onOpenMockTest,
  onOpenProgress,
  onSolvePaper,
  onDeleteSavedTopic,
  isSearching,
  searchError,
  savedTopics,
  savedNotes,
  pyqAttempts,
}) => {
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<StudyLevel>(preferredLevel);
  const [subject, setSubject] = useState<string>('All Subjects');
  const [explainFormat, setExplainFormat] = useState<WorkspaceTab>('overview');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [failedCards, setFailedCards] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);

  const availableSubjects = EXAM_SUBJECTS[normalizeExamTrack(level)];
  const activeFormatOption =
    EXPLAIN_FORMAT_OPTIONS.find((opt) => opt.id === explainFormat) ?? EXPLAIN_FORMAT_OPTIONS[0];

  useEffect(() => {
    setLevel(preferredLevel);
    const nextSubjects = EXAM_SUBJECTS[normalizeExamTrack(preferredLevel)];
    setSubject((prev) => (nextSubjects.includes(prev) ? prev : 'All Subjects'));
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
      onOpenAuth(trimmed, explainFormat);
      return;
    }
    await onSearchTopic(trimmed, level, subject, explainFormat);
  };

  const handleQuickTopic = async (topicName: string) => {
    setQuery(topicName);
    setSearchFocused(false);
    if (!isAuthenticated) {
      onOpenAuth(topicName, explainFormat);
      return;
    }
    await onSearchTopic(topicName, level, subject, explainFormat);
  };

  const handleLevelClick = (lvl: StudyLevel) => {
    setLevel(lvl);
    const nextSubjects = EXAM_SUBJECTS[normalizeExamTrack(lvl)];
    if (!nextSubjects.includes(subject)) {
      setSubject('All Subjects');
    }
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
              Competitive Exam Prep · JEE Main · NEET · UPSC CSE · GATE · SSC &amp; Olympiads
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance] max-w-2xl">
              Master high-yield concepts for competitive exams
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Built for aspirants preparing for JEE Mains, NEET, UPSC, GATE, SSC, and Olympiads. Search any topic for elimination shortcuts, trap alerts, visual diagrams, narrated AI videos, and timed negative-marking drills.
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
                        ? 'Search any exam topic (press / to focus)…'
                        : 'Enter an exam topic, then sign in to explain & save…'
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
                            onOpenFeatured(item, explainFormat);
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
                            onOpenFeatured(item, explainFormat);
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
                      <span>{activeFormatOption.cta}</span>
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
                    onClick={() => onOpenAuth(query.trim() || undefined, explainFormat)}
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

              {/* Competition Exam Track, Format & Subject Selector */}
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-slate-500">Explain format:</span>
                  <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
                    {EXPLAIN_FORMAT_OPTIONS.map((opt) => {
                      const FormatIcon = opt.icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setExplainFormat(opt.id)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            explainFormat === opt.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <FormatIcon
                            className={`h-3.5 w-3.5 ${explainFormat === opt.id ? 'text-sky-600' : 'text-slate-400'}`}
                            aria-hidden="true"
                          />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-slate-500">Exam track:</span>
                  <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
                    {COMPETITION_TRACKS.map((lvl) => (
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

                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-slate-500">Subject:</span>
                  <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
                    {availableSubjects.map((subj) => (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => setSubject(subj)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          subject === subj
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {subj}
                      </button>
                    ))}
                  </div>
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
              <p className="text-xs text-slate-200">Built for speed, retention, and accuracy</p>
              <p className="font-display text-base font-semibold mt-0.5">
                Shortcuts · Visuals · Video · +4/-1 Drill
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Study Modes Strip */}
      <section aria-label="Study Capabilities" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STUDY_CAPABILITIES.map((cap) => {
          const Icon = cap.icon;
          const previewBundle = savedTopics[0] ?? FEATURED_TOPICS[0];
          return (
            <button
              key={cap.title}
              type="button"
              onClick={() => onOpenFeatured(previewBundle, cap.tab)}
              className="group rounded-xl border border-slate-200 bg-white p-5 space-y-2.5 text-left hover:border-sky-300 transition-colors flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                    {cap.index}
                  </span>
                  <Icon className="h-4 w-4 text-sky-600" aria-hidden="true" />
                </div>
                <h2 className="font-display text-base font-semibold text-slate-900 group-hover:text-sky-700 transition-colors">
                  {cap.title}
                </h2>
                <p className="text-sm leading-relaxed text-slate-600">{cap.description}</p>
              </div>
              <span className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-sky-700">
                <span>{cap.actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
          );
        })}
      </section>

      {/* Notes to Quiz Launch Strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">
              Custom Notes Quiz · Written · Photo · PDF
            </p>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Have your own notes? Turn them into a quiz
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Paste written notes, upload or paste a photo of handwritten pages, or upload a PDF handout to extract a clean summary and generate exam-style MCQs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenNotes('text')}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <span>Open Notes Studio</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 border-t border-slate-100 pt-5">
          <button
            type="button"
            onClick={() => onOpenNotes('text')}
            className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left hover:border-sky-300 hover:bg-sky-50/50 transition-colors"
          >
            <NotebookPen className="h-5 w-5 text-sky-600 mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-900">Paste Written Notes</p>
              <p className="text-xs text-slate-600">Type or paste lecture summaries and formulas</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenNotes('photo')}
            className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left hover:border-sky-300 hover:bg-sky-50/50 transition-colors"
          >
            <Camera className="h-5 w-5 text-sky-600 mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-900">Upload / Paste Photo</p>
              <p className="text-xs text-slate-600">Handwritten notebook pages or textbook snaps</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenNotes('pdf')}
            className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left hover:border-sky-300 hover:bg-sky-50/50 transition-colors"
          >
            <FileText className="h-5 w-5 text-sky-600 mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-900">Upload PDF Notes</p>
              <p className="text-xs text-slate-600">Lecture handouts, slides, or chapter PDFs</p>
            </div>
          </button>
        </div>

        {isAuthenticated && savedNotes.length > 0 && (
          <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-medium text-slate-500">Recent notes:</span>
            {savedNotes.slice(0, 4).map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => onOpenNotes(note.sourceType, note)}
                className="font-medium text-sky-700 hover:text-sky-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                {note.title} ({note.questions.length} Qs)
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Custom Mock Test Builder Launch Strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500">
            Custom Mock Simulator · Countdown Timer · MSQ &amp; Negative Marking · PYQ + AI
          </p>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Create a custom timed mock test
          </h2>
          <p className="text-sm text-slate-600 max-w-2xl">
            Pick your time limit, exam, subject, single or multiple correct answers (MSQ), custom negative marking (+4/-1, +2/-0.67, or zero), difficulty tier, and Previous Year + AI question mix.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenMockTest}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-medium text-white hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          <span>Create Mock Test</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>

      {/* Progress Quick Snapshot Strip */}
      {isAuthenticated && (
        <section className="rounded-xl border border-slate-200 bg-white px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-700">
            <BarChart3 className="h-4 w-4 text-sky-600 shrink-0" aria-hidden="true" />
            <span className="font-semibold text-slate-900">Study Progress</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono text-xs tabular-nums">
              {savedTopics.length} topics · {savedNotes.length} notes · {pyqAttempts.length} quizzes saved
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenProgress}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <span>Open Progress Dashboard</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>
      )}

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

      {/* Previous Year Papers Quick Launch */}
      <section className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
              Previous Year Papers
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Solve 2024–2019 exam papers by exam and subject with timed negative marking.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPapers}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <span>All Years &amp; Custom Paper</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {CURATED_PYQ_PAPERS.map((paper) => (
            <article
              key={paper.id}
              className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{paper.exam}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{paper.year}</span>
                  <span aria-hidden="true">·</span>
                  <span>{paper.subject}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSolvePaper(paper)}
                  className="text-left block"
                >
                  <h3 className="font-display text-lg font-semibold text-slate-900 hover:text-sky-700 transition-colors leading-snug">
                    {paper.title}
                  </h3>
                </button>
                <p className="text-xs text-slate-600">
                  {paper.shiftOrPaper} ·{' '}
                  <span className="font-mono tabular-nums">{paper.questions.length} questions</span>
                </p>
              </div>

              <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  {paper.exam === 'UPSC CSE' ? '+2 / -0.67' : '+4 / -1'}
                </span>
                <button
                  type="button"
                  onClick={() => onSolvePaper(paper)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
                >
                  <span>Solve Paper</span>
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
