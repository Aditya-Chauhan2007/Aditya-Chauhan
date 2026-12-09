import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Image as ImageIcon,
  Loader2,
  PlayCircle,
  Search,
} from 'lucide-react';
import { ConceptBundle, PracticeQuestion, StudyLevel, WorkspaceTab } from '../types/concept';
import { PyqAttemptRecord } from '../firebase';
import { ImageExplainer } from './ImageExplainer';
import { VideoExplainer } from './VideoExplainer';
import { QuestionPractice } from './QuestionPractice';

interface ConceptWorkspaceProps {
  concept: ConceptBundle;
  activeTab: WorkspaceTab;
  isAuthenticated: boolean;
  onOpenAuth: (pendingTopic?: string, targetTab?: WorkspaceTab) => void;
  onChangeTab: (tab: WorkspaceTab) => void;
  onBackHome: () => void;
  onSearchTopic: (
    topic: string,
    level: StudyLevel,
    subject?: string,
    targetTab?: WorkspaceTab
  ) => Promise<void>;
  isSearching: boolean;
  searchError: string | null;
  onAppendQuestions: (newQuestions: PracticeQuestion[]) => void;
  onSavePyqAttempt?: (
    attempt: Omit<PyqAttemptRecord, 'id' | 'ownerUid' | 'createdAtMs'>
  ) => Promise<void>;
  onOpenPapers?: () => void;
}

export const ConceptWorkspace: React.FC<ConceptWorkspaceProps> = ({
  concept,
  activeTab,
  isAuthenticated,
  onOpenAuth,
  onChangeTab,
  onBackHome,
  onSearchTopic,
  isSearching,
  searchError,
  onAppendQuestions,
  onSavePyqAttempt,
  onOpenPapers,
}) => {
  const [quickQuery, setQuickQuery] = useState('');

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    if (!trimmed || isSearching) return;
    if (!isAuthenticated) {
      onOpenAuth(trimmed, activeTab);
      return;
    }
    await onSearchTopic(trimmed, concept.level, concept.subject, activeTab);
    setQuickQuery('');
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-8">
      {/* Topic Top Header */}
      <div className="space-y-5 border-b border-slate-200 pb-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors self-start whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </button>

          <form onSubmit={handleQuickSubmit} className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder={
                  activeTab === 'image'
                    ? 'Search another topic in image format…'
                    : activeTab === 'video'
                      ? 'Search another topic in video format…'
                      : 'Search another topic…'
                }
                aria-label="Search another topic"
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none min-h-[40px]"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || !quickQuery.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {isSearching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>
                  {activeTab === 'image'
                    ? 'Explain Image'
                    : activeTab === 'video'
                      ? 'Explain Video'
                      : 'Explain'}
                </span>
              )}
            </button>
          </form>
        </div>

        {searchError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {searchError}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{concept.subject || concept.category}</span>
            <span aria-hidden="true">·</span>
            <span>{concept.level} Track</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{concept.studyMinutes} min study</span>
            {concept.examFocus && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-sky-700">{concept.examFocus}</span>
              </>
            )}
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance] max-w-3xl">
            {concept.topic}
          </h1>
          <p className="text-base text-slate-600 max-w-3xl leading-relaxed">{concept.tagline}</p>
        </div>

        {/* Workspace Mode Tabs */}
        <div
          role="tablist"
          aria-label="Study Modes"
          className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1.5 w-fit max-w-full overflow-x-auto"
        >
          {(
            [
              { id: 'overview', label: 'Overview', icon: BookOpen },
              { id: 'image', label: 'Image Explainer', icon: ImageIcon },
              { id: 'video', label: 'AI Video Explainer', icon: PlayCircle },
              { id: 'practice', label: 'Practice Quiz', icon: ClipboardCheck },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeTab(id)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-sky-600' : 'text-slate-500'}`}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Mode Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-8 space-y-8">
            {/* Core Summary */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5">
              <div className="space-y-2">
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  Core Idea
                </h2>
                <p className="text-base leading-relaxed text-slate-700">{concept.summary}</p>
              </div>

              <div className="border-t border-slate-100 pt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500">Real-World Analogy</p>
                  <p className="font-display text-base font-semibold text-slate-900">
                    {concept.analogyTitle}
                  </p>
                  <p className="text-sm leading-relaxed text-slate-700">{concept.analogy}</p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-500">
                      {concept.coreFormulaLabel}
                    </p>
                    <p className="font-mono text-sm sm:text-base font-medium text-slate-900 break-words pt-1">
                      {concept.coreFormula}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">
                    Governing relationship for {concept.topic}
                  </p>
                </div>

                {concept.shortcutMethod && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-4 space-y-1.5">
                    <p className="text-xs font-semibold text-sky-800">
                      Exam Speed Shortcut &amp; Elimination
                    </p>
                    <p className="text-sm leading-relaxed text-slate-800">
                      {concept.shortcutMethod}
                    </p>
                  </div>
                )}

                {concept.commonTrap && (
                  <div className="rounded-lg border border-red-200 bg-red-50/70 p-4 space-y-1.5">
                    <p className="text-xs font-semibold text-red-800">
                      Common Exam Trap (Avoid Negative Marks)
                    </p>
                    <p className="text-sm leading-relaxed text-red-950">
                      {concept.commonTrap}
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Progressive Learning Stages */}
            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900">
                How It Works Step by Step
              </h2>
              <div className="space-y-3">
                {concept.stages.map((stage) => (
                  <div
                    key={stage.stepNumber}
                    className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-2"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-sky-700 tabular-nums">
                        {String(stage.stepNumber).padStart(2, '0')}.
                      </span>
                      <h3 className="font-display text-lg font-semibold text-slate-900">
                        {stage.title}
                      </h3>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-700">{stage.summary}</p>
                    <p className="text-xs font-medium text-slate-500 pt-1">
                      Key takeaway: <span className="text-slate-800">{stage.takeaway}</span>
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right Column: Launch Interactive Modes + Glossary */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Explore Interactive Modes
              </h3>
              <p className="text-sm text-slate-600">
                Switch between visual diagrams, narrated video, and question practice.
              </p>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onChangeTab('image')}
                  className="w-full flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3 text-left text-sm font-medium text-slate-900 hover:border-sky-300 hover:bg-sky-50/50 transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <ImageIcon className="h-4 w-4 text-sky-600" aria-hidden="true" />
                    <span>Open Image Explainer</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onChangeTab('video')}
                  className="w-full flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3 text-left text-sm font-medium text-slate-900 hover:border-sky-300 hover:bg-sky-50/50 transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <PlayCircle className="h-4 w-4 text-sky-600" aria-hidden="true" />
                    <span>Watch AI Video Explainer</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onChangeTab('practice')}
                  className="w-full flex items-center justify-between gap-3 rounded-lg bg-sky-600 px-4 py-3 text-left text-sm font-medium text-white hover:bg-sky-700 transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <ClipboardCheck className="h-4 w-4 text-white" aria-hidden="true" />
                    <span>Start Practice Quiz ({concept.questions.length})</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-sky-100" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h3 className="font-display text-lg font-semibold text-slate-900">Key Terms</h3>
              <dl className="space-y-4 divide-y divide-slate-100">
                {concept.keyTerms.map((item) => (
                  <div key={item.term} className="pt-3 first:pt-0 space-y-1">
                    <dt className="text-sm font-semibold text-slate-900">{item.term}</dt>
                    <dd className="text-xs leading-relaxed text-slate-600">{item.definition}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </aside>
        </div>
      )}

      {activeTab === 'image' && <ImageExplainer concept={concept} />}
      {activeTab === 'video' && <VideoExplainer concept={concept} />}
      {activeTab === 'practice' && (
        <QuestionPractice
          concept={concept}
          isAuthenticated={isAuthenticated}
          onAppendQuestions={onAppendQuestions}
          onSavePyqAttempt={onSavePyqAttempt}
          onOpenPapers={onOpenPapers}
          onOpenAuth={() => onOpenAuth()}
        />
      )}
    </main>
  );
};
