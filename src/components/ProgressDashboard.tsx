import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Lock,
  NotebookPen,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  COMPETITION_TRACKS,
  CompetitionTrack,
  ConceptBundle,
  StudyNoteBundle,
} from '../types/concept';
import { PyqAttemptRecord, SavedStudyNoteRecord, SavedTopicRecord } from '../firebase';

interface ProgressDashboardProps {
  isAuthenticated: boolean;
  savedTopics: SavedTopicRecord[];
  savedNotes: SavedStudyNoteRecord[];
  attempts: PyqAttemptRecord[];
  onBackHome: () => void;
  onOpenAuth: () => void;
  onOpenTopic: (topic: ConceptBundle) => void;
  onOpenNote: (note: StudyNoteBundle) => void;
  onOpenPapers: () => void;
  onOpenMockTest?: () => void;
  onOpenNotesStudio: () => void;
  onDeleteAttempt: (attemptId: string) => Promise<void>;
}

type TypeFilter = 'all' | 'pyq' | 'mock' | 'practice' | 'notes';

function formatDuration(seconds: number): string {
  if (seconds <= 0) return '00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function classifyAttemptType(year: string): 'pyq' | 'mock' | 'notes' | 'practice' {
  if (year === 'Notes Quiz') return 'notes';
  if (year === 'Mock Test') return 'mock';
  if (year === 'Practice') return 'practice';
  return 'pyq';
}

function attemptTypeLabel(year: string): string {
  if (year === 'Notes Quiz') return 'Notes Quiz';
  if (year === 'Mock Test') return 'Custom Mock Test';
  if (year === 'Practice') return 'Topic & Subject';
  return `Past Paper · ${year}`;
}

export const ProgressDashboard: React.FC<ProgressDashboardProps> = ({
  isAuthenticated,
  savedTopics,
  savedNotes,
  attempts,
  onBackHome,
  onOpenAuth,
  onOpenTopic,
  onOpenNote,
  onOpenPapers,
  onOpenMockTest,
  onOpenNotesStudio,
  onDeleteAttempt,
}) => {
  const [examFilter, setExamFilter] = useState<'All' | CompetitionTrack>('All');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const examFilteredAttempts = useMemo(() => {
    if (examFilter === 'All') return attempts;
    return attempts.filter((a) => a.exam === examFilter);
  }, [attempts, examFilter]);

  const tableAttempts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return examFilteredAttempts.filter((a) => {
      const kind = classifyAttemptType(a.year);
      if (typeFilter !== 'all' && kind !== typeFilter) return false;
      if (q) {
        const hay = `${a.paperTitle} ${a.exam} ${a.subject} ${a.year}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [examFilteredAttempts, typeFilter, searchQuery]);

  const kpis = useMemo(() => {
    let totalCorrect = 0;
    let totalWrong = 0;
    let totalTimeSec = 0;
    let scoreRatioSum = 0;

    examFilteredAttempts.forEach((a) => {
      totalCorrect += a.correct;
      totalWrong += a.wrong;
      totalTimeSec += a.elapsedSec;
      const numericScore = Number(a.score);
      if (Number.isFinite(numericScore) && a.maxScore > 0) {
        scoreRatioSum += Math.max(0, numericScore / a.maxScore);
      }
    });

    const totalAnswered = totalCorrect + totalWrong;
    const accuracyPct =
      totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
    const avgScorePct =
      examFilteredAttempts.length > 0
        ? Math.round((scoreRatioSum / examFilteredAttempts.length) * 100)
        : 0;
    const avgPaceSec =
      totalAnswered > 0 ? Math.round(totalTimeSec / totalAnswered) : 0;

    return {
      totalCorrect,
      totalWrong,
      totalAnswered,
      totalTimeSec,
      accuracyPct,
      avgScorePct,
      avgPaceSec,
    };
  }, [examFilteredAttempts]);

  const subjectStats = useMemo(() => {
    const map = new Map<
      string,
      {
        subject: string;
        attempts: number;
        correct: number;
        wrong: number;
        topicsAndNotes: number;
      }
    >();

    const ensureEntry = (subjectName: string) => {
      const clean = subjectName.trim() || 'General';
      let existing = map.get(clean);
      if (!existing) {
        existing = {
          subject: clean,
          attempts: 0,
          correct: 0,
          wrong: 0,
          topicsAndNotes: 0,
        };
        map.set(clean, existing);
      }
      return existing;
    };

    examFilteredAttempts.forEach((a) => {
      const entry = ensureEntry(a.subject);
      entry.attempts += 1;
      entry.correct += a.correct;
      entry.wrong += a.wrong;
    });

    savedTopics
      .filter((t) => examFilter === 'All' || t.level === examFilter)
      .forEach((t) => {
        const entry = ensureEntry(t.subject || t.category);
        entry.topicsAndNotes += 1;
      });

    savedNotes
      .filter((n) => examFilter === 'All' || n.exam === examFilter)
      .forEach((n) => {
        const entry = ensureEntry(n.subject);
        entry.topicsAndNotes += 1;
      });

    return Array.from(map.values()).sort((a, b) => {
      const totalA = a.correct + a.wrong + a.topicsAndNotes;
      const totalB = b.correct + b.wrong + b.topicsAndNotes;
      return totalB - totalA;
    });
  }, [examFilteredAttempts, savedTopics, savedNotes, examFilter]);

  const handleDelete = async (attemptId: string) => {
    setDeletingId(attemptId);
    try {
      await onDeleteAttempt(attemptId);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-10">
      {/* Header */}
      <div className="space-y-4 border-b border-slate-200 pb-6">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Home</span>
        </button>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-500">
              Exam Readiness · Accuracy · Pace · Topic &amp; Notes Coverage
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Your Study Progress
            </h1>
            <p className="text-base text-slate-600 max-w-2xl leading-relaxed">
              Track accuracy, negative-marking scores, question pace, and subject coverage across your topic drills, notes quizzes, and past papers.
            </p>
          </div>

          {isAuthenticated && (
            <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1 self-start lg:self-auto">
              {(['All', ...COMPETITION_TRACKS] as const).map((track) => (
                <button
                  key={track}
                  type="button"
                  onClick={() => setExamFilter(track)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    examFilter === track
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {track}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {!isAuthenticated ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sky-600">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Sign in to sync your study progress
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Your quiz accuracy, past paper scores, studied topics, and uploaded notes are synced to your account so you can track improvement over time.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-6 py-3 text-sm font-medium text-white hover:bg-sky-700 transition-colors"
            >
              <span>Sign In / Create Account</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* 4-Column KPI Strip */}
          <section
            aria-label="Progress Summary Metrics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Overall Accuracy</span>
                <BarChart3 className="h-4 w-4 text-sky-600" aria-hidden="true" />
              </div>
              <p className="font-mono text-3xl font-bold tabular-nums text-slate-900">
                {kpis.totalAnswered > 0 ? `${kpis.accuracyPct}%` : '--'}
              </p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {kpis.totalCorrect} right · {kpis.totalWrong} wrong
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Avg Net Score</span>
                <TrendingUp className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              </div>
              <p className="font-mono text-3xl font-bold tabular-nums text-slate-900">
                {examFilteredAttempts.length > 0 ? `${kpis.avgScorePct}%` : '--'}
              </p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {examFilteredAttempts.length} saved quizzes
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Study Library</span>
                <BookOpen className="h-4 w-4 text-sky-600" aria-hidden="true" />
              </div>
              <p className="font-mono text-3xl font-bold tabular-nums text-slate-900">
                {savedTopics.length + savedNotes.length}
              </p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {savedTopics.length} topics · {savedNotes.length} notes
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Avg Question Pace</span>
                <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
              </div>
              <p className="font-mono text-3xl font-bold tabular-nums text-slate-900">
                {kpis.avgPaceSec > 0 ? `${kpis.avgPaceSec}s/Q` : '--'}
              </p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                Total drill {formatDuration(kpis.totalTimeSec)}
              </p>
            </div>
          </section>

          {/* Subject Coverage & Accuracy Breakdown */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  Subject Accuracy &amp; Coverage
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Spot strong areas and low-accuracy subjects that need targeted revision.
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {subjectStats.length} subjects active
              </span>
            </div>

            {subjectStats.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  No subject activity recorded yet for {examFilter === 'All' ? 'any exam track' : examFilter}. Complete a quiz or study a topic to see subject mastery here.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onOpenPapers}
                    className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-700 transition-colors"
                  >
                    Solve a Past Paper
                  </button>
                  {onOpenMockTest && (
                    <button
                      type="button"
                      onClick={onOpenMockTest}
                      className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
                    >
                      Create Mock Test
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenNotesStudio}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
                  >
                    Upload Notes Quiz
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {subjectStats.map((row) => {
                  const answered = row.correct + row.wrong;
                  const acc = answered > 0 ? Math.round((row.correct / answered) * 100) : null;
                  const status =
                    acc === null
                      ? { label: 'Studied', color: 'text-slate-600', bar: 'bg-sky-500', icon: BookOpen }
                      : acc >= 75
                        ? { label: 'Strong', color: 'text-emerald-700', bar: 'bg-emerald-600', icon: CheckCircle2 }
                        : acc >= 50
                          ? { label: 'Building', color: 'text-amber-700', bar: 'bg-amber-500', icon: TrendingUp }
                          : { label: 'Needs Focus', color: 'text-red-600', bar: 'bg-red-600', icon: AlertTriangle };
                  const StatusIcon = status.icon;

                  return (
                    <div
                      key={row.subject}
                      className="py-3.5 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center"
                    >
                      <div className="sm:col-span-4 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {row.subject}
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {row.attempts} quizzes · {row.topicsAndNotes} topics/notes
                        </p>
                      </div>

                      <div className="sm:col-span-4 flex items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${status.bar}`}
                            style={{ width: `${acc !== null ? Math.max(6, acc) : 25}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 w-10 text-right">
                          {acc !== null ? `${acc}%` : '--'}
                        </span>
                      </div>

                      <div className="sm:col-span-2 text-xs font-mono tabular-nums text-slate-600 sm:text-right">
                        {answered > 0 ? `${row.correct}/${answered} right` : 'No quiz yet'}
                      </div>

                      <div className="sm:col-span-2 flex sm:justify-end">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${status.color}`}
                        >
                          <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{status.label}</span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Quiz, Notes & Past Paper Score Log */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  Quiz &amp; Past Paper Log
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Completed quizzes save automatically or via &ldquo;Save Score to Progress&rdquo; in the scoreboard.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'mock', label: 'Mock Tests' },
                      { id: 'pyq', label: 'Past Papers' },
                      { id: 'practice', label: 'Topic & Subject' },
                      { id: 'notes', label: 'Notes Quiz' },
                    ] as const
                  ).map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTypeFilter(id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        typeFilter === id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter attempts…"
                    aria-label="Filter quiz attempts"
                    className="rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none min-h-[34px]"
                  />
                </div>
              </div>
            </div>

            {tableAttempts.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  {attempts.length === 0
                    ? 'You have not recorded any quiz scores yet. Finish any quiz or past paper to log your first score.'
                    : 'No saved attempts match the selected filter.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                      <th className="py-3 px-5">Assessment</th>
                      <th className="py-3 px-4">Track · Subject</th>
                      <th className="py-3 px-4 text-right">Score</th>
                      <th className="py-3 px-4 text-right">Accuracy</th>
                      <th className="py-3 px-4 text-right">Time</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {tableAttempts.map((attempt) => {
                      const answered = attempt.correct + attempt.wrong;
                      const acc =
                        answered > 0 ? Math.round((attempt.correct / answered) * 100) : 0;
                      return (
                        <tr
                          key={attempt.id}
                          className="hover:bg-slate-50/60 transition-colors"
                        >
                          <td className="py-3 px-5">
                            <p className="font-medium text-slate-900">{attempt.paperTitle}</p>
                            <p className="text-xs text-slate-500">
                              {attemptTypeLabel(attempt.year)}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {attempt.exam} · {attempt.subject}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                            {attempt.score}/{attempt.maxScore}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                            <span className="text-emerald-700 font-semibold">{attempt.correct}R</span>
                            {' / '}
                            <span className="text-red-600 font-semibold">{attempt.wrong}W</span>
                            {' · '}
                            <span className="text-slate-700">{acc}%</span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                            {formatDuration(attempt.elapsedSec)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              disabled={deletingId === attempt.id}
                              onClick={() => handleDelete(attempt.id)}
                              aria-label={`Delete attempt ${attempt.paperTitle}`}
                              className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                            >
                              {deletingId === attempt.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Studied Topics & Saved Notes Quick Review */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Studied Topics
                </h2>
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  {savedTopics.length}
                </span>
              </div>
              {savedTopics.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Topics you search and explain will appear here for quick revision.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {savedTopics.slice(0, 6).map((topic) => (
                    <li key={topic.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {topic.topic}
                        </p>
                        <p className="text-xs text-slate-500">
                          {topic.level} · {topic.subject || topic.category}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenTopic(topic)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
                      >
                        <span>Review</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Uploaded Notes &amp; Quizzes
                </h2>
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  {savedNotes.length}
                </span>
              </div>
              {savedNotes.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-sm text-slate-500">
                    Upload written notes, photos, or PDFs in Notes Quiz to track them here.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenNotesStudio}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900"
                  >
                    <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open Notes Studio</span>
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {savedNotes.slice(0, 6).map((note) => (
                    <li key={note.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {note.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {note.exam} · {note.subject} ·{' '}
                          <span className="font-mono tabular-nums">
                            {note.questions.length} Qs
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenNote(note)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Open Quiz</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </main>
  );
};
