import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookCheck,
  Clock,
  FileText,
  Loader2,
  Trash2,
} from 'lucide-react';
import {
  COMPETITION_TRACKS,
  CompetitionTrack,
  EXAM_SUBJECTS,
  PreviousYearPaper,
  PYQ_YEARS,
  PyqYear,
} from '../types/concept';
import { CURATED_PYQ_PAPERS } from '../data/previousYearPapers';
import { PyqAttemptRecord } from '../firebase';

interface PreviousYearPapersProps {
  initialExam: CompetitionTrack;
  isAuthenticated: boolean;
  pyqAttempts: PyqAttemptRecord[];
  onBackHome: () => void;
  onOpenPaper: (paper: PreviousYearPaper) => void;
  onOpenMockTest?: () => void;
  onDeleteAttempt: (attemptId: string) => Promise<void>;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PreviousYearPapers: React.FC<PreviousYearPapersProps> = ({
  initialExam,
  isAuthenticated,
  pyqAttempts,
  onBackHome,
  onOpenPaper,
  onOpenMockTest,
  onDeleteAttempt,
}) => {
  const [selectedExam, setSelectedExam] = useState<CompetitionTrack>(initialExam);
  const [selectedSubject, setSelectedSubject] = useState<string>('All Subjects');
  const [selectedYear, setSelectedYear] = useState<PyqYear>('2024');
  const [filterExam, setFilterExam] = useState<'All' | CompetitionTrack>('All');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingAttemptId, setDeletingAttemptId] = useState<string | null>(null);

  const availableSubjects = EXAM_SUBJECTS[selectedExam];

  const handleExamChange = (exam: CompetitionTrack) => {
    setSelectedExam(exam);
    const nextSubjects = EXAM_SUBJECTS[exam];
    if (!nextSubjects.includes(selectedSubject)) {
      setSelectedSubject('All Subjects');
    }
  };

  const handleGenerateCustomPaper = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Check if an exact curated paper matches first for instant launch
    const curatedMatch = CURATED_PYQ_PAPERS.find(
      (p) =>
        p.exam === selectedExam &&
        p.year === selectedYear &&
        (selectedSubject === 'All Subjects' || p.subject === selectedSubject)
    );
    if (curatedMatch) {
      onOpenPaper(curatedMatch);
      return;
    }

    setIsGenerating(true);
    try {
      const res = await fetch('/api/pyq', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam: selectedExam,
          subject: selectedSubject,
          year: selectedYear,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not load previous year paper.');
      }
      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error('No questions returned for this paper.');
      }

      const paper: PreviousYearPaper = {
        id: `pyq-${selectedExam}-${selectedSubject}-${selectedYear}-${Date.now()}`
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-'),
        title:
          selectedSubject === 'All Subjects'
            ? `${selectedExam} ${selectedYear} · Past Paper Drill`
            : `${selectedExam} ${selectedYear} · ${selectedSubject}`,
        exam: selectedExam,
        subject: selectedSubject,
        year: selectedYear,
        shiftOrPaper: `${selectedYear} Pattern Set`,
        questions: data.questions.map((q: PreviousYearPaper['questions'][number], idx: number) => ({
          ...q,
          id: q.id || `pyq-${selectedYear}-${idx}-${Date.now()}`,
        })),
      };
      onOpenPaper(paper);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate paper right now.');
    } finally {
      setIsGenerating(false);
    }
  };

  const filteredCurated =
    filterExam === 'All'
      ? CURATED_PYQ_PAPERS
      : CURATED_PYQ_PAPERS.filter((p) => p.exam === filterExam);

  const handleDelete = async (attemptId: string) => {
    setDeletingAttemptId(attemptId);
    try {
      await onDeleteAttempt(attemptId);
    } finally {
      setDeletingAttemptId(null);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-12">
      {/* Top Back Bar & Title */}
      <div className="space-y-4 border-b border-slate-200 pb-6">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Home</span>
        </button>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Past Paper Archive · Timed Negative-Marking Simulation
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Previous Year Question Papers
          </h1>
          <p className="text-base text-slate-600 max-w-3xl leading-relaxed">
            Practice authentic previous year sets or launch a custom Exam, Subject, and Year paper from 2019 to 2024 with instant negative marking and red wrong-answer review.
          </p>
        </div>
      </div>

      {/* Custom Exam / Subject / Year Paper Builder */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Launch a Year &amp; Subject Paper
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Choose your exam track, subject, and year to start a 5-question past paper drill (expandable to 10+ questions).
            </p>
          </div>
          {onOpenMockTest && (
            <button
              type="button"
              onClick={onOpenMockTest}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              <span>Create Custom Mock (Timer &amp; MSQ)</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <form onSubmit={handleGenerateCustomPaper} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Exam Track</span>
              <select
                aria-label="Paper exam track"
                value={selectedExam}
                onChange={(e) => handleExamChange(e.target.value as CompetitionTrack)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none min-h-[42px]"
              >
                {COMPETITION_TRACKS.map((track) => (
                  <option key={track} value={track}>
                    {track}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Subject</span>
              <select
                aria-label="Paper subject"
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none min-h-[42px]"
              >
                {availableSubjects.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Exam Year</span>
              <select
                aria-label="Paper year"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value as PyqYear)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none min-h-[42px]"
              >
                {PYQ_YEARS.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500">
              Marking auto-aligns to {selectedExam === 'UPSC CSE' ? '+2 / -0.67' : '+4 / -1'} · Adjustable inside drill
            </p>
            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Preparing {selectedYear} Paper…</span>
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Open {selectedExam} {selectedYear}
                    {selectedSubject !== 'All Subjects' ? ` · ${selectedSubject}` : ''}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Curated Previous Year Papers Grid */}
      <section className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Featured Past Papers
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Instant ready-to-attempt papers across all major competitive exams.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
            {(['All', ...COMPETITION_TRACKS] as const).map((track) => (
              <button
                key={track}
                type="button"
                onClick={() => setFilterExam(track)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filterExam === track
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {track}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredCurated.map((paper) => (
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
                <h3 className="font-display text-lg font-semibold text-slate-900 leading-snug">
                  {paper.title}
                </h3>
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
                  onClick={() => onOpenPaper(paper)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
                >
                  <span>Solve Paper</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Persisted Past Paper Attempts */}
      {isAuthenticated && (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-slate-200 pb-3">
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Your Saved Paper Scores
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {pyqAttempts.length} recorded
            </span>
          </div>

          {pyqAttempts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 flex items-center gap-3">
              <BookCheck className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>
                Finish any Previous Year Paper and click &ldquo;Save Score&rdquo; in the scoreboard to log your progress here.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {pyqAttempts.map((attempt) => {
                const accuracy =
                  attempt.correct + attempt.wrong > 0
                    ? Math.round((attempt.correct / (attempt.correct + attempt.wrong)) * 100)
                    : 0;
                return (
                  <div
                    key={attempt.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-slate-500 truncate">
                        {attempt.exam} · {attempt.subject} ·{' '}
                        <span className="font-mono tabular-nums">{attempt.year}</span>
                      </p>
                      <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                        {attempt.paperTitle}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {attempt.score}/{attempt.maxScore} pts
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-emerald-700">
                          {attempt.correct} right
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-red-600">
                          {attempt.wrong} wrong
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{accuracy}%</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                          {formatDuration(attempt.elapsedSec)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={deletingAttemptId === attempt.id}
                      onClick={() => handleDelete(attempt.id)}
                      aria-label={`Delete score for ${attempt.paperTitle}`}
                      className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
                    >
                      {deletingAttemptId === attempt.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </main>
  );
};
