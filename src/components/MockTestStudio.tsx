import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  CheckSquare,
  Clock,
  Flag,
  HelpCircle,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  COMPETITION_TRACKS,
  CompetitionTrack,
  EXAM_SUBJECTS,
  MockDifficulty,
  MockSourceMix,
  MockTestBundle,
  PracticeQuestion,
  QuestionAnswerMode,
} from '../types/concept';
import { CURATED_PYQ_PAPERS } from '../data/previousYearPapers';
import { PyqAttemptRecord, SavedMockTestRecord } from '../firebase';

interface MockTestStudioProps {
  initialExam: CompetitionTrack;
  isAuthenticated: boolean;
  savedMocks: SavedMockTestRecord[];
  onSaveMockTest: (mockTest: Omit<MockTestBundle, 'id'>) => Promise<SavedMockTestRecord | null>;
  onDeleteMockTest: (mockId: string) => Promise<void>;
  onSavePyqAttempt: (
    attempt: Omit<PyqAttemptRecord, 'id' | 'ownerUid' | 'createdAtMs'>
  ) => Promise<void>;
  onBackHome: () => void;
  onOpenAuth: () => void;
}

interface MarkingPreset {
  id: string;
  label: string;
  positive: number;
  negative: number;
}

const MARKING_PRESETS: MarkingPreset[] = [
  { id: 'jee', label: '+4 / -1 (JEE & NEET)', positive: 4, negative: 1 },
  { id: 'upsc', label: '+2 / -0.67 (UPSC CSE)', positive: 2, negative: 0.67 },
  { id: 'strict', label: '+4 / -2 (Strict Negative)', positive: 4, negative: 2 },
  { id: 'none4', label: '+4 / 0 (No Negative)', positive: 4, negative: 0 },
  { id: 'none1', label: '+1 / 0 (No Negative)', positive: 1, negative: 0 },
];

const DURATION_PRESETS = [10, 15, 20, 30, 45, 60] as const;
const QUESTION_COUNT_PRESETS = [5, 10, 15, 20] as const;

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatNum(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function getCorrectIndices(q: PracticeQuestion): number[] {
  if (Array.isArray(q.correctIndices) && q.correctIndices.length > 0) {
    return Array.from(new Set(q.correctIndices)).sort((a, b) => a - b);
  }
  return [q.correctIndex];
}

function isMultipleChoiceQuestion(q: PracticeQuestion): boolean {
  return q.questionType === 'multiple' || getCorrectIndices(q).length > 1;
}

function gradeQuestion(
  q: PracticeQuestion,
  pickedIndices: number[],
  positiveMarks: number,
  negativeMarks: number
): { status: 'unattempted' | 'correct' | 'partial' | 'wrong'; delta: number } {
  if (!pickedIndices || pickedIndices.length === 0) {
    return { status: 'unattempted', delta: 0 };
  }
  const correctSet = getCorrectIndices(q);
  const pickedUnique = Array.from(new Set(pickedIndices)).sort((a, b) => a - b);
  const hasWrongChoice = pickedUnique.some((idx) => !correctSet.includes(idx));

  if (hasWrongChoice) {
    return { status: 'wrong', delta: -negativeMarks };
  }
  if (pickedUnique.length === correctSet.length) {
    return { status: 'correct', delta: positiveMarks };
  }
  // Partial credit only possible for MSQ where all picked options are valid subsets
  const partialMarks =
    Math.round(((positiveMarks * pickedUnique.length) / correctSet.length) * 100) / 100;
  return { status: 'partial', delta: partialMarks };
}

function pullCuratedPyqs(
  exam: CompetitionTrack,
  subject: string,
  difficulty: MockDifficulty,
  maxPull: number
): PracticeQuestion[] {
  if (maxPull <= 0) return [];
  const matching: PracticeQuestion[] = [];
  CURATED_PYQ_PAPERS.filter((paper) => paper.exam === exam).forEach((paper) => {
    paper.questions.forEach((q) => {
      const subjectOk =
        subject === 'All Subjects' ||
        (q.subject || paper.subject).toLowerCase() === subject.toLowerCase();
      const diffOk = difficulty === 'Mixed' || q.difficulty === difficulty;
      if (subjectOk && diffOk) {
        matching.push({
          ...q,
          id: `curated-${q.id}-${Date.now()}`,
          questionType: 'single',
          correctIndices: [q.correctIndex],
          sourceTag: q.sourceTag ? `PYQ · ${q.sourceTag}` : `PYQ · ${paper.exam} ${paper.year}`,
        });
      }
    });
  });
  return matching.slice(0, maxPull);
}

export const MockTestStudio: React.FC<MockTestStudioProps> = ({
  initialExam,
  isAuthenticated,
  savedMocks,
  onSaveMockTest,
  onDeleteMockTest,
  onSavePyqAttempt,
  onBackHome,
  onOpenAuth,
}) => {
  // Builder configuration state
  const [title, setTitle] = useState('');
  const [exam, setExam] = useState<CompetitionTrack>(initialExam);
  const [subject, setSubject] = useState<string>('All Subjects');
  const [topicFocus, setTopicFocus] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<number>(15);
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [answerMode, setAnswerMode] = useState<QuestionAnswerMode>('mixed');
  const [difficulty, setDifficulty] = useState<MockDifficulty>('Mixed');
  const [sourceMix, setSourceMix] = useState<MockSourceMix>('mixed');
  const [markingPresetId, setMarkingPresetId] = useState<string>(
    initialExam === 'UPSC CSE' ? 'upsc' : 'jee'
  );
  const [positiveMarks, setPositiveMarks] = useState<number>(
    initialExam === 'UPSC CSE' ? 2 : 4
  );
  const [negativeMarks, setNegativeMarks] = useState<number>(
    initialExam === 'UPSC CSE' ? 0.67 : 1
  );

  const [isGenerating, setIsGenerating] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [deletingMockId, setDeletingMockId] = useState<string | null>(null);

  // Active Mock Test Runner state
  const [activeMock, setActiveMock] = useState<MockTestBundle | null>(null);
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [markedForReview, setMarkedForReview] = useState<Record<string, boolean>>({});
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'unattempted'>('all');
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [timedOut, setTimedOut] = useState<boolean>(false);
  const [isSavingScore, setIsSavingScore] = useState<boolean>(false);
  const [scoreSaved, setScoreSaved] = useState<boolean>(false);
  const autoSavedRef = useRef<boolean>(false);

  const availableSubjects = EXAM_SUBJECTS[exam];

  const handleExamChange = (nextExam: CompetitionTrack) => {
    setExam(nextExam);
    const nextSubjects = EXAM_SUBJECTS[nextExam];
    if (!nextSubjects.includes(subject)) {
      setSubject('All Subjects');
    }
    if (nextExam === 'UPSC CSE') {
      setMarkingPresetId('upsc');
      setPositiveMarks(2);
      setNegativeMarks(0.67);
    } else {
      setMarkingPresetId('jee');
      setPositiveMarks(4);
      setNegativeMarks(1);
    }
  };

  const handlePresetClick = (preset: MarkingPreset) => {
    setMarkingPresetId(preset.id);
    setPositiveMarks(preset.positive);
    setNegativeMarks(preset.negative);
  };

  const startMockSession = useCallback((bundle: MockTestBundle) => {
    setActiveMock(bundle);
    setAnswers({});
    setMarkedForReview({});
    setRevealedHints({});
    setReviewFilter('all');
    setSecondsLeft(bundle.durationMinutes * 60);
    setTimerRunning(true);
    setSubmitted(false);
    setTimedOut(false);
    setScoreSaved(false);
    autoSavedRef.current = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Countdown timer
  useEffect(() => {
    if (!activeMock || !timerRunning || submitted) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setSubmitted(true);
          setTimedOut(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeMock, timerRunning, submitted]);

  // Compute live & final evaluation
  const evaluation = useMemo(() => {
    if (!activeMock) {
      return {
        attempted: 0,
        correct: 0,
        partial: 0,
        wrong: 0,
        unattempted: 0,
        netScore: 0,
        maxScore: 0,
        penaltyLost: 0,
        accuracyPct: 0,
        elapsedSec: 0,
        wrongList: [] as Array<{
          question: PracticeQuestion;
          number: number;
          pickedIndices: number[];
          correctIndices: number[];
          delta: number;
        }>,
      };
    }

    let attempted = 0;
    let correct = 0;
    let partial = 0;
    let wrong = 0;
    let netScore = 0;
    let penaltyLost = 0;
    const wrongList: Array<{
      question: PracticeQuestion;
      number: number;
      pickedIndices: number[];
      correctIndices: number[];
      delta: number;
    }> = [];

    activeMock.questions.forEach((q, idx) => {
      const picked = answers[q.id] ?? [];
      if (picked.length > 0) {
        attempted += 1;
      }
      const res = gradeQuestion(q, picked, activeMock.positiveMarks, activeMock.negativeMarks);
      netScore += res.delta;
      if (res.status === 'correct') {
        correct += 1;
      } else if (res.status === 'partial') {
        partial += 1;
      } else if (res.status === 'wrong') {
        wrong += 1;
        penaltyLost += activeMock.negativeMarks;
        wrongList.push({
          question: q,
          number: idx + 1,
          pickedIndices: picked,
          correctIndices: getCorrectIndices(q),
          delta: res.delta,
        });
      }
    });

    const total = activeMock.questions.length;
    const unattempted = total - attempted;
    const maxScore = Math.max(1, Math.round(total * activeMock.positiveMarks));
    const accuracyPct = attempted > 0 ? Math.round(((correct + partial) / attempted) * 100) : 0;
    const elapsedSec = Math.max(0, activeMock.durationMinutes * 60 - secondsLeft);

    return {
      attempted,
      correct,
      partial,
      wrong,
      unattempted,
      netScore: Math.round(netScore * 100) / 100,
      maxScore,
      penaltyLost: Math.round(penaltyLost * 100) / 100,
      accuracyPct,
      elapsedSec,
      wrongList,
    };
  }, [activeMock, answers, secondsLeft]);

  // Auto-save attempt to Progress when test is submitted by signed-in student
  useEffect(() => {
    if (!activeMock || !submitted || !isAuthenticated || scoreSaved || autoSavedRef.current) {
      return;
    }
    autoSavedRef.current = true;
    setIsSavingScore(true);
    void onSavePyqAttempt({
      paperTitle: activeMock.title,
      exam: activeMock.exam,
      subject: activeMock.subject,
      year: 'Mock Test',
      score: formatNum(evaluation.netScore),
      maxScore: evaluation.maxScore,
      correct: evaluation.correct,
      wrong: evaluation.wrong,
      total: activeMock.questions.length,
      elapsedSec: evaluation.elapsedSec,
    })
      .then(() => {
        setScoreSaved(true);
      })
      .catch((err) => {
        console.error('Mock test score save failed:', err);
      })
      .finally(() => {
        setIsSavingScore(false);
      });
  }, [activeMock, submitted, isAuthenticated, scoreSaved, evaluation, onSavePyqAttempt]);

  const handleBuildMockTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuildError(null);
    setIsGenerating(true);

    const safeCount = Math.max(3, Math.min(25, Math.round(questionCount || 10)));
    const safeDuration = Math.max(5, Math.min(180, Math.round(durationMinutes || 15)));
    const safePos = Math.max(1, Math.min(10, Number(positiveMarks) || 4));
    const safeNeg = Math.max(0, Math.min(5, Number(negativeMarks) || 0));
    const cleanFocus = topicFocus.trim();
    const resolvedTitle =
      title.trim() ||
      `${exam}${subject !== 'All Subjects' ? ` · ${subject}` : ''}${cleanFocus ? ` (${cleanFocus})` : ''} Mock`;

    try {
      // Pull authentic curated PYQs when sourceMix includes PYQs and mode allows single-choice
      let curatedSeed: PracticeQuestion[] = [];
      if (sourceMix !== 'ai' && answerMode !== 'multiple' && !cleanFocus) {
        const maxCurated =
          sourceMix === 'pyq'
            ? Math.min(4, Math.floor(safeCount * 0.5))
            : Math.min(3, Math.floor(safeCount * 0.35));
        curatedSeed = pullCuratedPyqs(exam, subject, difficulty, maxCurated);
      }

      const neededFromAi = Math.max(1, safeCount - curatedSeed.length);
      const res = await fetch('/api/mock-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam,
          subject,
          topicFocus: cleanFocus,
          questionCount: neededFromAi,
          answerMode,
          difficulty,
          sourceMix,
          existingQuestions: curatedSeed.map((q) => q.question),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate mock test.');
      }

      const aiQuestions = Array.isArray(data.questions)
        ? (data.questions as PracticeQuestion[])
        : [];
      const combined = [...curatedSeed, ...aiQuestions].slice(0, safeCount);
      if (combined.length === 0) {
        throw new Error('No mock test questions were returned. Please try again.');
      }

      const draftBundle: Omit<MockTestBundle, 'id'> = {
        title: resolvedTitle.slice(0, 140),
        exam,
        subject,
        durationMinutes: safeDuration,
        answerMode,
        difficulty,
        sourceMix,
        positiveMarks: safePos,
        negativeMarks: safeNeg,
        ...(cleanFocus ? { topicFocus: cleanFocus } : {}),
        questions: combined,
      };

      let finalBundle: MockTestBundle = {
        ...draftBundle,
        id: `mock-local-${Date.now()}`,
      };

      if (isAuthenticated) {
        try {
          const saved = await onSaveMockTest(draftBundle);
          if (saved) {
            finalBundle = saved;
          }
        } catch (saveErr) {
          console.error('Could not save mock test to Firestore:', saveErr);
        }
      }

      startMockSession(finalBundle);
    } catch (err) {
      setBuildError(
        err instanceof Error ? err.message : 'Unable to create mock test right now.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleOption = (question: PracticeQuestion, optionIdx: number) => {
    if (submitted) return;
    const isMulti = isMultipleChoiceQuestion(question);
    setAnswers((prev) => {
      const current = prev[question.id] ?? [];
      if (!isMulti) {
        return {
          ...prev,
          [question.id]: current.includes(optionIdx) ? [] : [optionIdx],
        };
      }
      const exists = current.includes(optionIdx);
      const next = exists
        ? current.filter((i) => i !== optionIdx)
        : [...current, optionIdx].sort((a, b) => a - b);
      return {
        ...prev,
        [question.id]: next,
      };
    });
  };

  const handleClearResponse = (questionId: string) => {
    if (submitted) return;
    setAnswers((prev) => {
      const copy = { ...prev };
      delete copy[questionId];
      return copy;
    });
  };

  const handleSubmitTest = () => {
    setTimerRunning(false);
    setSubmitted(true);
    setTimedOut(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveManualScore = async () => {
    if (!activeMock) return;
    if (!isAuthenticated) {
      onOpenAuth();
      return;
    }
    if (scoreSaved || isSavingScore) return;
    setIsSavingScore(true);
    try {
      await onSavePyqAttempt({
        paperTitle: activeMock.title,
        exam: activeMock.exam,
        subject: activeMock.subject,
        year: 'Mock Test',
        score: formatNum(evaluation.netScore),
        maxScore: evaluation.maxScore,
        correct: evaluation.correct,
        wrong: evaluation.wrong,
        total: activeMock.questions.length,
        elapsedSec: evaluation.elapsedSec,
      });
      autoSavedRef.current = true;
      setScoreSaved(true);
    } finally {
      setIsSavingScore(false);
    }
  };

  const handleDeleteMock = async (mockId: string) => {
    setDeletingMockId(mockId);
    try {
      await onDeleteMockTest(mockId);
    } finally {
      setDeletingMockId(null);
    }
  };

  // Filtered questions when reviewing after submission
  const visibleQuestions = useMemo(() => {
    if (!activeMock) return [];
    return activeMock.questions
      .map((q, index) => ({ q, number: index + 1 }))
      .filter(({ q }) => {
        if (!submitted || reviewFilter === 'all') return true;
        const picked = answers[q.id] ?? [];
        const graded = gradeQuestion(
          q,
          picked,
          activeMock.positiveMarks,
          activeMock.negativeMarks
        );
        if (reviewFilter === 'wrong') return graded.status === 'wrong';
        if (reviewFilter === 'unattempted') return graded.status === 'unattempted';
        return true;
      });
  }, [activeMock, submitted, reviewFilter, answers]);

  // ============================================================================
  // ACTIVE TIMED MOCK TEST VIEW
  // ============================================================================
  if (activeMock) {
    const lowTime = secondsLeft <= 120 && secondsLeft > 30;
    const criticalTime = secondsLeft <= 30;

    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-8">
        {/* Sticky Mock Exam Top Bar */}
        <div className="sticky top-[61px] z-20 rounded-xl border border-slate-200 bg-white/95 backdrop-blur-sm px-4 py-3.5 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setActiveMock(null);
                  }}
                  className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mock Builder</span>
                </button>
                <span aria-hidden="true">·</span>
                <span>{activeMock.exam}</span>
                <span aria-hidden="true">·</span>
                <span>{activeMock.subject}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  +{formatNum(activeMock.positiveMarks)} / -{formatNum(activeMock.negativeMarks)}
                </span>
              </div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate">
                {activeMock.title}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {!submitted ? (
                <>
                  <div
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-mono font-bold tabular-nums ${
                      criticalTime
                        ? 'border-red-300 bg-red-50 text-red-700'
                        : lowTime
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : 'border-slate-200 bg-slate-50 text-slate-900'
                    }`}
                  >
                    <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{formatCountdown(secondsLeft)}</span>
                    <button
                      type="button"
                      onClick={() => setTimerRunning((r) => !r)}
                      aria-label={timerRunning ? 'Pause countdown' : 'Resume countdown'}
                      className="text-slate-500 hover:text-slate-900 ml-1"
                    >
                      {timerRunning ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleSubmitTest}
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    <span>Submit Mock Test</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => startMockSession(activeMock)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Re-attempt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMock(null)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    <span>New Mock Test</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {submitted && timedOut && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            Time expired — your mock test was automatically submitted and graded below.
          </div>
        )}

        {submitted && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: `All (${activeMock.questions.length})` },
                  { id: 'wrong', label: `Wrong (${evaluation.wrong})` },
                  { id: 'unattempted', label: `Skipped (${evaluation.unattempted})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setReviewFilter(item.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    reviewFilter === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <p className="text-xs text-slate-500">
              MSQ Rule: Exact match earns full +{formatNum(activeMock.positiveMarks)}; subset without wrong picks earns partial; any wrong option triggers -{formatNum(activeMock.negativeMarks)}.
            </p>
          </div>
        )}

        {/* Questions + Right Palette / Scoreboard & Red Wrong Answers Column */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-8 space-y-6">
            {visibleQuestions.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
                No questions in this filter category.
              </div>
            ) : (
              visibleQuestions.map(({ q, number }) => {
                const picked = answers[q.id] ?? [];
                const isMulti = isMultipleChoiceQuestion(q);
                const correctSet = getCorrectIndices(q);
                const graded = submitted
                  ? gradeQuestion(
                      q,
                      picked,
                      activeMock.positiveMarks,
                      activeMock.negativeMarks
                    )
                  : null;
                const isMarked = Boolean(markedForReview[q.id]);
                const showHint = Boolean(revealedHints[q.id]);

                return (
                  <article
                    id={`mock-q-${q.id}`}
                    key={q.id}
                    className={`rounded-xl border bg-white p-6 space-y-5 transition-colors ${
                      graded?.status === 'wrong'
                        ? 'border-red-400 ring-1 ring-red-200'
                        : graded?.status === 'correct'
                          ? 'border-emerald-300'
                          : graded?.status === 'partial'
                            ? 'border-amber-300'
                            : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums font-semibold text-slate-800">
                          Question {String(number).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-sky-700">
                          {isMulti ? 'Multiple Correct (MSQ)' : 'Single Choice'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{q.difficulty}</span>
                        {q.sourceTag && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-700">{q.sourceTag}</span>
                          </>
                        )}
                      </div>

                      {!submitted ? (
                        <div className="flex items-center gap-3">
                          {picked.length > 0 && (
                            <button
                              type="button"
                              onClick={() => handleClearResponse(q.id)}
                              className="text-xs font-medium text-slate-500 hover:text-slate-900"
                            >
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setMarkedForReview((prev) => ({
                                ...prev,
                                [q.id]: !prev[q.id],
                              }))
                            }
                            className={`inline-flex items-center gap-1 text-xs font-medium transition-colors ${
                              isMarked
                                ? 'text-amber-700'
                                : 'text-slate-500 hover:text-slate-900'
                            }`}
                          >
                            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isMarked ? 'Marked' : 'Mark for Review'}</span>
                          </button>
                        </div>
                      ) : (
                        graded && (
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold font-mono tabular-nums ${
                              graded.status === 'correct'
                                ? 'text-emerald-700'
                                : graded.status === 'partial'
                                  ? 'text-amber-700'
                                  : graded.status === 'wrong'
                                    ? 'text-red-600'
                                    : 'text-slate-500'
                            }`}
                          >
                            {graded.status === 'correct' ? (
                              <>
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                <span>Correct (+{formatNum(graded.delta)})</span>
                              </>
                            ) : graded.status === 'partial' ? (
                              <>
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                <span>Partial (+{formatNum(graded.delta)})</span>
                              </>
                            ) : graded.status === 'wrong' ? (
                              <>
                                <XCircle className="h-4 w-4" aria-hidden="true" />
                                <span>Wrong ({formatNum(graded.delta)})</span>
                              </>
                            ) : (
                              <span>Skipped (0)</span>
                            )}
                          </span>
                        )
                      )}
                    </div>

                    <div className="space-y-1">
                      <h2 className="text-base sm:text-lg font-semibold leading-snug text-slate-900">
                        {q.question}
                      </h2>
                      {isMulti && !submitted && (
                        <p className="text-xs text-sky-700">
                          Select all options that apply (more than one option may be correct).
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = picked.includes(optIdx);
                        const isRightChoice = correctSet.includes(optIdx);
                        const isWrongPick = submitted && isPicked && !isRightChoice;
                        const isMissedRight = submitted && !isPicked && isRightChoice;

                        let optionStyle =
                          'border-slate-200 bg-white text-slate-800 hover:border-sky-400 hover:bg-sky-50/40';
                        let letterStyle = 'text-slate-500';

                        if (submitted) {
                          if (isWrongPick) {
                            optionStyle =
                              'border-red-600 bg-red-600 text-white font-medium shadow-xs';
                            letterStyle = 'text-red-100';
                          } else if (isRightChoice) {
                            optionStyle =
                              'border-emerald-500 bg-emerald-50 text-emerald-950 font-medium';
                            letterStyle = 'text-emerald-700';
                          } else {
                            optionStyle = 'border-slate-200 bg-slate-50/60 text-slate-500';
                            letterStyle = 'text-slate-400';
                          }
                        } else if (isPicked) {
                          optionStyle = 'border-sky-600 bg-sky-50 text-sky-950 font-medium';
                          letterStyle = 'text-sky-700';
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() => handleToggleOption(q, optIdx)}
                            className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${optionStyle}`}
                          >
                            {isMulti ? (
                              isPicked ? (
                                <CheckSquare
                                  className={`h-4 w-4 mt-0.5 shrink-0 ${
                                    isWrongPick ? 'text-white' : 'text-sky-600'
                                  }`}
                                  aria-hidden="true"
                                />
                              ) : (
                                <Square
                                  className="h-4 w-4 mt-0.5 shrink-0 text-slate-400"
                                  aria-hidden="true"
                                />
                              )
                            ) : null}

                            <span className={`font-mono text-xs font-semibold mt-0.5 shrink-0 ${letterStyle}`}>
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            <span className="flex-1 leading-relaxed">{opt}</span>

                            {isWrongPick && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-white shrink-0 mt-0.5">
                                <XCircle className="h-4 w-4" aria-hidden="true" />
                                <span>Wrong</span>
                              </span>
                            )}
                            {submitted && isRightChoice && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0 mt-0.5">
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                <span>{isMissedRight ? 'Missed Correct' : 'Correct'}</span>
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {!submitted && (
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedHints((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-sky-700 transition-colors"
                        >
                          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{showHint ? 'Hide Hint' : 'Strategy Hint'}</span>
                        </button>
                        <span className="text-xs text-slate-400 font-mono tabular-nums">
                          {picked.length > 0
                            ? `Selected: ${picked.map((i) => String.fromCharCode(65 + i)).join(', ')}`
                            : 'Unattempted'}
                        </span>
                      </div>
                    )}

                    {showHint && !submitted && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                        <span className="font-semibold text-slate-900">Hint: </span>
                        {q.hint}
                      </div>
                    )}

                    {submitted && (
                      <div
                        className={`rounded-lg border px-4 py-3.5 text-sm leading-relaxed ${
                          graded?.status === 'correct'
                            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                            : graded?.status === 'wrong'
                              ? 'border-red-300 bg-red-50 text-red-950'
                              : 'border-slate-200 bg-slate-50 text-slate-800'
                        }`}
                      >
                        <span className="font-semibold">
                          {graded?.status === 'wrong' ? 'Why that was wrong: ' : 'Solution: '}
                        </span>
                        {q.explanation}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>

          {/* Right Sidebar: Question Palette (During Test) + Scoreboard & Red Wrong Column (After Submit) */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-28">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-slate-500">
                  {submitted ? 'Mock Test Result' : 'Question Palette'}
                </h2>
                <span className="font-mono text-xs tabular-nums font-semibold text-slate-900">
                  {submitted
                    ? `${formatNum(evaluation.netScore)} / ${evaluation.maxScore} pts`
                    : `${evaluation.attempted}/${activeMock.questions.length} answered`}
                </span>
              </div>

              {submitted ? (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5">
                      <p className="font-mono text-xl font-bold tabular-nums text-emerald-700">
                        {evaluation.correct}
                      </p>
                      <p className="text-[11px] font-medium text-emerald-800">Right</p>
                    </div>
                    <div className="rounded-lg border border-red-300 bg-red-600 p-2.5 text-white">
                      <p className="font-mono text-xl font-bold tabular-nums">
                        {evaluation.wrong}
                      </p>
                      <p className="text-[11px] font-medium text-red-100">Wrong</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <p className="font-mono text-xl font-bold tabular-nums text-slate-800">
                        {evaluation.unattempted}
                      </p>
                      <p className="text-[11px] font-medium text-slate-600">Skipped</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Accuracy</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {evaluation.accuracyPct}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Penalty</span>
                      <span className="font-mono tabular-nums font-semibold text-red-600">
                        {evaluation.penaltyLost > 0 ? `-${formatNum(evaluation.penaltyLost)}` : '0'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Time Used</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {formatCountdown(evaluation.elapsedSec)}
                      </span>
                    </div>
                    {evaluation.partial > 0 && (
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Partial MSQ</span>
                        <span className="font-mono tabular-nums font-semibold text-amber-700">
                          {evaluation.partial}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={handleSaveManualScore}
                      disabled={isSavingScore || scoreSaved}
                      className={`w-full inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                        scoreSaved
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60'
                      }`}
                    >
                      {isSavingScore ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {scoreSaved
                          ? 'Saved to Progress'
                          : isAuthenticated
                            ? 'Save Score to Progress'
                            : 'Sign In to Save Score'}
                      </span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-5 gap-2">
                    {activeMock.questions.map((q, idx) => {
                      const answered = (answers[q.id]?.length ?? 0) > 0;
                      const marked = Boolean(markedForReview[q.id]);
                      return (
                        <a
                          key={q.id}
                          href={`#mock-q-${q.id}`}
                          className={`flex h-9 items-center justify-center rounded-lg border font-mono text-xs font-semibold tabular-nums transition-colors ${
                            marked
                              ? 'border-amber-400 bg-amber-50 text-amber-900'
                              : answered
                                ? 'border-sky-600 bg-sky-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {idx + 1}
                        </a>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs bg-sky-600" />
                      Answered
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs border border-amber-400 bg-amber-100" />
                      Marked
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs border border-slate-300 bg-slate-100" />
                      Unanswered
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleSubmitTest}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors min-h-[40px]"
                  >
                    <span>Finish &amp; Grade Mock Test</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {submitted && (
              <div
                className={`rounded-xl border p-5 space-y-3 ${
                  evaluation.wrongList.length > 0
                    ? 'border-red-300 bg-red-50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2
                    className={`text-xs font-semibold ${
                      evaluation.wrongList.length > 0 ? 'text-red-800' : 'text-slate-500'
                    }`}
                  >
                    Wrong Answers Review
                  </h2>
                  <span
                    className={`font-mono text-xs tabular-nums font-semibold ${
                      evaluation.wrongList.length > 0 ? 'text-red-700' : 'text-slate-400'
                    }`}
                  >
                    {evaluation.wrongList.length}
                  </span>
                </div>

                {evaluation.wrongList.length === 0 ? (
                  <p className="text-xs leading-relaxed text-slate-500">
                    Zero negative-marking errors! Any wrong attempt appears here in red for quick error-log review.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {evaluation.wrongList.map(
                      ({ question, number, pickedIndices, correctIndices, delta }) => (
                        <a
                          key={question.id}
                          href={`#mock-q-${question.id}`}
                          className="block rounded-lg border border-red-300 bg-white p-3.5 space-y-2 hover:border-red-500 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold tabular-nums text-red-700">
                              Question {String(number).padStart(2, '0')}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 font-mono tabular-nums">
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Wrong ({formatNum(delta)})</span>
                            </span>
                          </div>
                          <p className="text-xs font-medium text-slate-900 line-clamp-2">
                            {question.question}
                          </p>
                          <div className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs text-white">
                            <span className="font-semibold">
                              Your pick ({pickedIndices.map((i) => String.fromCharCode(65 + i)).join(', ')}):{' '}
                            </span>
                            <span>
                              {pickedIndices.map((i) => question.options[i]).join(' · ')}
                            </span>
                          </div>
                          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-900">
                            <span className="font-semibold">
                              Correct ({correctIndices.map((i) => String.fromCharCode(65 + i)).join(', ')}):{' '}
                            </span>
                            <span>
                              {correctIndices.map((i) => question.options[i]).join(' · ')}
                            </span>
                          </div>
                        </a>
                      )
                    )}
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      </main>
    );
  }

  // ============================================================================
  // MOCK TEST BUILDER + SAVED MOCK TESTS VIEW
  // ============================================================================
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

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Custom Mock Simulator · Countdown Timer · MSQ &amp; Negative Marking · PYQ + AI
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Create Your Own Mock Test
          </h1>
          <p className="text-base text-slate-600 max-w-3xl leading-relaxed">
            Configure exam, subject, countdown timer, single or multiple correct answers (MSQ), custom negative marking, difficulty tier, and question source blending Previous Year Papers with fresh AI questions.
          </p>
        </div>
      </div>

      {/* Builder Form + Summary Card */}
      <form onSubmit={handleBuildMockTest} className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
          {/* Exam & Subject & Focus */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <SlidersHorizontal className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>1. Exam, Subject &amp; Topic Focus</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600">Exam Track</span>
                <select
                  aria-label="Mock test exam track"
                  value={exam}
                  onChange={(e) => handleExamChange(e.target.value as CompetitionTrack)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none min-h-[42px]"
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
                  aria-label="Mock test subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none min-h-[42px]"
                >
                  {availableSubjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600">
                  Mock Test Title <span className="text-slate-400">(optional)</span>
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`e.g., ${exam} Weekend Speed Mock`}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none min-h-[42px]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600">
                  Chapter / Topic Focus <span className="text-slate-400">(optional)</span>
                </span>
                <input
                  type="text"
                  value={topicFocus}
                  onChange={(e) => setTopicFocus(e.target.value)}
                  placeholder="e.g., Rotational Motion, Monetary Policy"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none min-h-[42px]"
                />
              </label>
            </div>
          </div>

          {/* Time Limit & Question Count */}
          <div className="border-t border-slate-100 pt-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              2. Time Limit &amp; Question Count
            </h2>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">Duration (minutes)</span>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    aria-label="Custom duration in minutes"
                    value={durationMinutes}
                    onChange={(e) =>
                      setDurationMinutes(Math.max(5, Math.min(180, Number(e.target.value) || 5)))
                    }
                    className="w-20 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>
                <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
                  {DURATION_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDurationMinutes(mins)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-mono font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                        durationMinutes === mins
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">Questions</span>
                  <input
                    type="number"
                    min={3}
                    max={25}
                    aria-label="Custom question count"
                    value={questionCount}
                    onChange={(e) =>
                      setQuestionCount(Math.max(3, Math.min(25, Number(e.target.value) || 5)))
                    }
                    className="w-20 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>
                <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
                  {QUESTION_COUNT_PRESETS.map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setQuestionCount(cnt)}
                      className={`rounded-md px-3 py-1.5 text-xs font-mono font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                        questionCount === cnt
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cnt} Qs
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Answer Type & Difficulty & Question Source */}
          <div className="border-t border-slate-100 pt-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              3. Question Pattern, Difficulty &amp; Source
            </h2>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-slate-600 w-28 shrink-0">
                  Answer Format
                </span>
                <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { id: 'single', label: 'Single Correct' },
                      { id: 'mixed', label: 'Mixed (Single + Multiple)' },
                      { id: 'multiple', label: 'Multiple Correct (MSQ)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAnswerMode(opt.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        answerMode === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-slate-600 w-28 shrink-0">
                  Difficulty Level
                </span>
                <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
                  {(['Mixed', 'Concept Check', 'Application', 'Challenge'] as const).map(
                    (tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setDifficulty(tier)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          difficulty === tier
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tier}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-slate-600 w-28 shrink-0">
                  Question Source
                </span>
                <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { id: 'mixed', label: 'Previous Year + AI' },
                      { id: 'pyq', label: 'Previous Year (PYQ)' },
                      { id: 'ai', label: 'Fresh AI Questions' },
                    ] as const
                  ).map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => setSourceMix(src.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        sourceMix === src.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {src.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Negative Marking Scheme */}
          <div className="border-t border-slate-100 pt-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              4. Marking &amp; Negative Marking Scheme
            </h2>

            <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
              {MARKING_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    markingPresetId === preset.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4 sm:max-w-sm">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-emerald-700">Correct Marks (+)</span>
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  max={10}
                  value={positiveMarks}
                  onChange={(e) => {
                    setMarkingPresetId('custom');
                    setPositiveMarks(Math.max(1, Math.min(10, Number(e.target.value) || 1)));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-red-600">Negative Penalty (−)</span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={5}
                  value={negativeMarks}
                  onChange={(e) => {
                    setMarkingPresetId('custom');
                    setNegativeMarks(Math.max(0, Math.min(5, Number(e.target.value) || 0)));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </label>
            </div>
          </div>

          {buildError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {buildError}
            </div>
          )}
        </div>

        {/* Live Blueprint Summary + Launch Button */}
        <aside className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 space-y-5 lg:sticky lg:top-24">
          <div className="space-y-1 border-b border-slate-100 pb-4">
            <p className="text-xs font-medium text-slate-500">Mock Test Blueprint</p>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              {title.trim() || `${exam} · ${subject}`}
            </h2>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Time Limit</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900">
                {durationMinutes} min
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Questions</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900">
                {questionCount} Qs
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Max Score</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900">
                {formatNum(questionCount * positiveMarks)} pts
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Marking</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900">
                <span className="text-emerald-700">+{formatNum(positiveMarks)}</span>
                {' / '}
                <span className={negativeMarks > 0 ? 'text-red-600' : 'text-slate-500'}>
                  {negativeMarks > 0 ? `-${formatNum(negativeMarks)}` : '0'}
                </span>
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Answer Type</dt>
              <dd className="font-medium text-slate-900">
                {answerMode === 'single'
                  ? 'Single Correct'
                  : answerMode === 'multiple'
                    ? 'Multiple Correct (MSQ)'
                    : 'Single + MSQ Mix'}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Difficulty</dt>
              <dd className="font-medium text-slate-900">{difficulty}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Question Source</dt>
              <dd className="font-medium text-slate-900">
                {sourceMix === 'pyq'
                  ? 'Previous Year (PYQ)'
                  : sourceMix === 'ai'
                    ? 'Fresh AI'
                    : 'PYQ + AI Mix'}
              </dd>
            </div>
          </dl>

          <button
            type="submit"
            disabled={isGenerating}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60 transition-colors min-h-[46px]"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Building Mock Test…</span>
              </>
            ) : (
              <>
                <span>Start Timed Mock Test</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>

          {!isAuthenticated && (
            <p className="text-xs text-slate-500 text-center">
              <button
                type="button"
                onClick={onOpenAuth}
                className="font-semibold text-sky-700 hover:text-sky-900"
              >
                Sign in
              </button>{' '}
              to save your custom mock tests and track scores in Progress.
            </p>
          )}
        </aside>
      </form>

      {/* Saved Custom Mock Tests */}
      {isAuthenticated && savedMocks.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-slate-200 pb-3">
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Your Saved Mock Tests
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {savedMocks.length} saved
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {savedMocks.map((mock) => (
              <article
                key={mock.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="truncate">
                      {mock.exam} · {mock.subject}
                    </span>
                    <button
                      type="button"
                      disabled={deletingMockId === mock.id}
                      onClick={() => handleDeleteMock(mock.id)}
                      aria-label={`Delete mock test ${mock.title}`}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
                    >
                      {deletingMockId === mock.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  <h3 className="font-display text-lg font-semibold text-slate-900 leading-snug">
                    {mock.title}
                  </h3>

                  <p className="text-xs text-slate-600 font-mono tabular-nums">
                    {mock.durationMinutes} min · {mock.questions.length} Qs · +
                    {formatNum(mock.positiveMarks)}/-{formatNum(mock.negativeMarks)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {mock.difficulty} ·{' '}
                    {mock.answerMode === 'single'
                      ? 'Single Choice'
                      : mock.answerMode === 'multiple'
                        ? 'MSQ'
                        : 'Single + MSQ'}{' '}
                    ·{' '}
                    {mock.sourceMix === 'pyq'
                      ? 'PYQ'
                      : mock.sourceMix === 'ai'
                        ? 'AI'
                        : 'PYQ + AI'}
                  </p>
                </div>

                <div className="border-t border-slate-100 pt-3 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => startMockSession(mock)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
                  >
                    <span>Attempt Mock</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
};
