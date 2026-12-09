import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkCheck,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import {
  COMPETITION_TRACKS,
  CompetitionTrack,
  ConceptBundle,
  EXAM_SUBJECTS,
  normalizeExamTrack,
  PracticeQuestion,
  PreviousYearPaper,
  PYQ_YEARS,
  StudyNoteBundle,
} from '../types/concept';
import { CURATED_PYQ_PAPERS } from '../data/previousYearPapers';
import { PyqAttemptRecord } from '../firebase';

interface QuestionPracticeProps {
  concept: ConceptBundle;
  activePaper?: PreviousYearPaper | null;
  activeNote?: StudyNoteBundle | null;
  isAuthenticated?: boolean;
  onAppendQuestions: (newQuestions: PracticeQuestion[]) => void;
  onAppendNoteQuestions?: (newQuestions: PracticeQuestion[]) => void;
  onSavePyqAttempt?: (
    attempt: Omit<PyqAttemptRecord, 'id' | 'ownerUid' | 'createdAtMs'>
  ) => Promise<void>;
  onOpenPapers?: () => void;
  onOpenAuth?: () => void;
}

type DifficultyFilter = 'All' | PracticeQuestion['difficulty'];
type MarkingMode = 'negative' | 'upsc' | 'standard';

interface QuizScope {
  mode: 'topic' | 'subject' | 'pyq' | 'notes';
  exam: CompetitionTrack;
  subject: string;
  year: string;
  title: string;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getMarkingLabels(mode: MarkingMode) {
  if (mode === 'upsc') {
    return { scheme: '+2 / -0.67', right: '+2', wrong: '-0.67' };
  }
  if (mode === 'negative') {
    return { scheme: '+4 / -1', right: '+4', wrong: '-1' };
  }
  return { scheme: '+1 / 0', right: '+1', wrong: '0' };
}

function defaultMarkingForLevel(level: CompetitionTrack | ConceptBundle['level']): MarkingMode {
  if (level === 'UPSC CSE' || level === 'Aptitude / GS') return 'upsc';
  if (level === 'Beginner') return 'standard';
  return 'negative';
}

function resolveInitialSubject(concept: ConceptBundle, exam: CompetitionTrack): string {
  const subjects = EXAM_SUBJECTS[exam];
  if (concept.subject && subjects.includes(concept.subject)) {
    return concept.subject;
  }
  const catLower = concept.category.toLowerCase();
  const matched = subjects.find(
    (s) => s !== 'All Subjects' && catLower.includes(s.toLowerCase())
  );
  return matched || 'All Subjects';
}

export const QuestionPractice: React.FC<QuestionPracticeProps> = ({
  concept,
  activePaper = null,
  activeNote = null,
  isAuthenticated = false,
  onAppendQuestions,
  onAppendNoteQuestions,
  onSavePyqAttempt,
  onOpenPapers,
  onOpenAuth,
}) => {
  const initialExam = activePaper
    ? activePaper.exam
    : activeNote
      ? activeNote.exam
      : normalizeExamTrack(concept.level);
  const initialSubject = activePaper
    ? activePaper.subject
    : activeNote
      ? activeNote.subject
      : resolveInitialSubject(concept, initialExam);
  const initialYear = activePaper ? activePaper.year : 'Topic Drill';

  const [filter, setFilter] = useState<DifficultyFilter>('All');
  const [quizExam, setQuizExam] = useState<CompetitionTrack>(initialExam);
  const [quizSubject, setQuizSubject] = useState<string>(initialSubject);
  const [quizYear, setQuizYear] = useState<string>(initialYear);
  const [activeScope, setActiveScope] = useState<QuizScope>({
    mode: activePaper ? 'pyq' : activeNote ? 'notes' : 'topic',
    exam: initialExam,
    subject: initialSubject,
    year: initialYear,
    title: activePaper ? activePaper.title : activeNote ? activeNote.title : concept.topic,
  });
  const [customQuestions, setCustomQuestions] = useState<PracticeQuestion[] | null>(
    activePaper ? activePaper.questions : null
  );
  const [markingMode, setMarkingMode] = useState<MarkingMode>(() =>
    defaultMarkingForLevel(
      activePaper ? activePaper.exam : activeNote ? activeNote.exam : concept.level
    )
  );
  const [selectedOptions, setSelectedOptions] = useState<Record<string, number>>({});
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [isGeneratingMore, setIsGeneratingMore] = useState(false);
  const [isLoadingSubjectQuiz, setIsLoadingSubjectQuiz] = useState(false);
  const [isSavingScore, setIsSavingScore] = useState(false);
  const [scoreSaved, setScoreSaved] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const autoSavedRef = useRef(false);

  // Competition Drill Stopwatch
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);

  // Follow-up Tutor Q&A
  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpAnswer, setFollowUpAnswer] = useState<string | null>(null);
  const [isAskingFollowUp, setIsAskingFollowUp] = useState(false);

  const markingLabels = getMarkingLabels(markingMode);
  const availableSubjects = EXAM_SUBJECTS[quizExam];
  const activeQuestions =
    customQuestions ?? (activeNote ? activeNote.questions : concept.questions);
  const scopeChanged =
    quizExam !== activeScope.exam ||
    quizSubject !== activeScope.subject ||
    quizYear !== activeScope.year;

  // Reset drill state when switching concepts, activePaper, or activeNote id
  useEffect(() => {
    const nextExam = activePaper
      ? activePaper.exam
      : activeNote
        ? activeNote.exam
        : normalizeExamTrack(concept.level);
    const nextSubject = activePaper
      ? activePaper.subject
      : activeNote
        ? activeNote.subject
        : resolveInitialSubject(concept, nextExam);
    const nextYear = activePaper ? activePaper.year : 'Topic Drill';

    setQuizExam(nextExam);
    setQuizSubject(nextSubject);
    setQuizYear(nextYear);
    setActiveScope({
      mode: activePaper ? 'pyq' : activeNote ? 'notes' : 'topic',
      exam: nextExam,
      subject: nextSubject,
      year: nextYear,
      title: activePaper ? activePaper.title : activeNote ? activeNote.title : concept.topic,
    });
    setCustomQuestions(activePaper ? activePaper.questions : null);
    setFilter('All');
    setMarkingMode(
      defaultMarkingForLevel(
        activePaper ? activePaper.exam : activeNote ? activeNote.exam : concept.level
      )
    );
    setSelectedOptions({});
    setCheckedIds({});
    setRevealedHints({});
    setElapsedSec(0);
    setTimerRunning(true);
    setScoreSaved(false);
    autoSavedRef.current = false;
    setFollowUpAnswer(null);
    setQuizError(null);
  }, [
    concept.id,
    concept.level,
    concept.topic,
    concept.category,
    concept.subject,
    activePaper?.id,
    activeNote?.id,
  ]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const visibleQuestions = useMemo(() => {
    if (filter === 'All') return activeQuestions;
    return activeQuestions.filter((q) => q.difficulty === filter);
  }, [activeQuestions, filter]);

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    let wrong = 0;
    const wrongList: Array<{ question: PracticeQuestion; number: number; pickedIndex: number }> = [];
    activeQuestions.forEach((q, idx) => {
      if (checkedIds[q.id]) {
        answered += 1;
        const picked = selectedOptions[q.id];
        if (picked === q.correctIndex) {
          correct += 1;
        } else {
          wrong += 1;
          wrongList.push({ question: q, number: idx + 1, pickedIndex: picked });
        }
      }
    });
    const maxScore =
      markingMode === 'negative'
        ? activeQuestions.length * 4
        : markingMode === 'upsc'
          ? activeQuestions.length * 2
          : activeQuestions.length;
    const rawExamScore =
      markingMode === 'negative'
        ? correct * 4 - wrong
        : markingMode === 'upsc'
          ? correct * 2 - wrong * (2 / 3)
          : correct;
    const examScore = Number.isInteger(rawExamScore)
      ? String(rawExamScore)
      : rawExamScore.toFixed(2);
    const rawPenalty =
      markingMode === 'negative'
        ? wrong
        : markingMode === 'upsc'
          ? wrong * (2 / 3)
          : 0;
    const negativeLost = Number.isInteger(rawPenalty)
      ? rawPenalty === 0
        ? '0'
        : String(rawPenalty)
      : rawPenalty.toFixed(2);
    const accuracyPct = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    const avgSecPerQ = answered > 0 ? Math.round(elapsedSec / answered) : 0;

    return {
      answered,
      correct,
      wrong,
      wrongList,
      total: activeQuestions.length,
      maxScore,
      examScore,
      negativeLost,
      hasPenalty: rawPenalty > 0,
      accuracyPct,
      avgSecPerQ,
    };
  }, [activeQuestions, checkedIds, selectedOptions, markingMode, elapsedSec]);

  // Stop timer once all questions are answered, and auto-save to Progress when signed in
  useEffect(() => {
    if (stats.total > 0 && stats.answered === stats.total) {
      setTimerRunning(false);
      if (
        isAuthenticated &&
        onSavePyqAttempt &&
        !scoreSaved &&
        !autoSavedRef.current &&
        !isSavingScore
      ) {
        autoSavedRef.current = true;
        setIsSavingScore(true);
        void onSavePyqAttempt({
          paperTitle: activeScope.title,
          exam: activeScope.exam,
          subject: activeScope.subject,
          year:
            activeScope.mode === 'pyq'
              ? activeScope.year
              : activeScope.mode === 'notes'
                ? 'Notes Quiz'
                : 'Practice',
          score: stats.examScore,
          maxScore: stats.maxScore,
          correct: stats.correct,
          wrong: stats.wrong,
          total: stats.total,
          elapsedSec,
        })
          .then(() => {
            setScoreSaved(true);
          })
          .catch((err) => {
            console.error('Auto-save progress error:', err);
          })
          .finally(() => {
            setIsSavingScore(false);
          });
      }
    }
  }, [
    stats.answered,
    stats.total,
    stats.examScore,
    stats.maxScore,
    stats.correct,
    stats.wrong,
    elapsedSec,
    isAuthenticated,
    onSavePyqAttempt,
    scoreSaved,
    isSavingScore,
    activeScope.title,
    activeScope.exam,
    activeScope.subject,
    activeScope.mode,
    activeScope.year,
  ]);

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    if (checkedIds[questionId]) return;
    setSelectedOptions((prev) => ({ ...prev, [questionId]: optionIdx }));
    setCheckedIds((prev) => ({ ...prev, [questionId]: true }));
    setScoreSaved(false);
    autoSavedRef.current = false;
  };

  const handleResetQuiz = () => {
    setSelectedOptions({});
    setCheckedIds({});
    setRevealedHints({});
    setElapsedSec(0);
    setTimerRunning(true);
    setScoreSaved(false);
    autoSavedRef.current = false;
  };

  const handleQuizExamChange = (nextExam: CompetitionTrack) => {
    setQuizExam(nextExam);
    const nextSubjects = EXAM_SUBJECTS[nextExam];
    if (!nextSubjects.includes(quizSubject)) {
      setQuizSubject('All Subjects');
    }
    setMarkingMode(defaultMarkingForLevel(nextExam));
  };

  const handleLoadSubjectQuiz = async () => {
    setIsLoadingSubjectQuiz(true);
    setQuizError(null);
    try {
      const isPyq = quizYear !== 'Topic Drill';

      if (isPyq) {
        const curated = CURATED_PYQ_PAPERS.find(
          (p) =>
            p.exam === quizExam &&
            p.year === quizYear &&
            (quizSubject === 'All Subjects' || p.subject === quizSubject)
        );
        if (curated) {
          setCustomQuestions(curated.questions);
          setActiveScope({
            mode: 'pyq',
            exam: curated.exam,
            subject: curated.subject,
            year: curated.year,
            title: curated.title,
          });
          setFilter('All');
          setSelectedOptions({});
          setCheckedIds({});
          setRevealedHints({});
          setElapsedSec(0);
          setTimerRunning(true);
          setScoreSaved(false);
          setIsLoadingSubjectQuiz(false);
          return;
        }
      }

      const endpoint = isPyq ? '/api/pyq' : '/api/practice';
      const bodyPayload = isPyq
        ? {
            exam: quizExam,
            subject: quizSubject,
            year: quizYear,
            existingQuestions: [],
          }
        : {
            topic: quizSubject === 'All Subjects' ? quizExam : `${quizExam} ${quizSubject}`,
            level: quizExam,
            subject: quizSubject,
            mode: 'subject',
            existingQuestions: [],
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not load quiz.');
      }
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        const stamped = data.questions.map((q: PracticeQuestion, idx: number) => ({
          ...q,
          id: `${isPyq ? 'pyq' : 'subj'}-${Date.now()}-${idx}`,
        }));
        const nextTitle = isPyq
          ? quizSubject === 'All Subjects'
            ? `${quizExam} ${quizYear} · Past Paper`
            : `${quizExam} ${quizYear} · ${quizSubject}`
          : quizSubject === 'All Subjects'
            ? `${quizExam} Mixed Drill`
            : `${quizExam} · ${quizSubject}`;
        setCustomQuestions(stamped);
        setActiveScope({
          mode: isPyq ? 'pyq' : 'subject',
          exam: quizExam,
          subject: quizSubject,
          year: quizYear,
          title: nextTitle,
        });
        setFilter('All');
        setSelectedOptions({});
        setCheckedIds({});
        setRevealedHints({});
        setElapsedSec(0);
        setTimerRunning(true);
        setScoreSaved(false);
      }
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Could not load quiz.');
    } finally {
      setIsLoadingSubjectQuiz(false);
    }
  };

  const handleBackToTopicQuiz = () => {
    const initialExamVal = activeNote
      ? activeNote.exam
      : normalizeExamTrack(concept.level);
    const initialSubjectVal = activeNote
      ? activeNote.subject
      : resolveInitialSubject(concept, initialExamVal);
    setCustomQuestions(null);
    setQuizExam(initialExamVal);
    setQuizSubject(initialSubjectVal);
    setQuizYear('Topic Drill');
    setActiveScope({
      mode: activeNote ? 'notes' : 'topic',
      exam: initialExamVal,
      subject: initialSubjectVal,
      year: 'Topic Drill',
      title: activeNote ? activeNote.title : concept.topic,
    });
    setMarkingMode(defaultMarkingForLevel(activeNote ? activeNote.exam : concept.level));
    setFilter('All');
    setSelectedOptions({});
    setCheckedIds({});
    setRevealedHints({});
    setElapsedSec(0);
    setTimerRunning(true);
    setScoreSaved(false);
  };

  const handleGenerateMore = async () => {
    setIsGeneratingMore(true);
    setQuizError(null);
    try {
      const isNotes = activeScope.mode === 'notes' && Boolean(activeNote);
      const isPyq = activeScope.mode === 'pyq';
      const endpoint = isNotes
        ? '/api/notes-quiz/more'
        : isPyq
          ? '/api/pyq'
          : '/api/practice';
      const bodyPayload = isNotes && activeNote
        ? {
            title: activeNote.title,
            exam: activeNote.exam,
            subject: activeNote.subject,
            extractedText: activeNote.extractedText,
            existingQuestions: activeQuestions.map((q) => q.question),
          }
        : isPyq
          ? {
              exam: activeScope.exam,
              subject: activeScope.subject,
              year: activeScope.year,
              existingQuestions: activeQuestions.map((q) => q.question),
            }
          : {
              topic: activeScope.mode === 'topic' ? concept.topic : activeScope.title,
              level: activeScope.exam,
              subject: activeScope.subject,
              mode: activeScope.mode,
              existingQuestions: activeQuestions.map((q) => q.question),
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate more questions.');
      }
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        const stamped = data.questions.map((q: PracticeQuestion, idx: number) => ({
          ...q,
          id: `${q.id || 'extra'}-${Date.now()}-${idx}`,
        }));
        if (isNotes && onAppendNoteQuestions) {
          onAppendNoteQuestions(stamped);
        } else if ((activeScope.mode === 'subject' || activeScope.mode === 'pyq') && customQuestions) {
          setCustomQuestions([...customQuestions, ...stamped]);
        } else {
          onAppendQuestions(stamped);
        }
        setTimerRunning(true);
        setScoreSaved(false);
      }
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Could not load extra questions.');
    } finally {
      setIsGeneratingMore(false);
    }
  };

  const handleSaveScore = async () => {
    if (!isAuthenticated) {
      onOpenAuth?.();
      return;
    }
    if (!onSavePyqAttempt || stats.answered === 0 || isSavingScore) return;
    setIsSavingScore(true);
    setQuizError(null);
    try {
      await onSavePyqAttempt({
        paperTitle: activeScope.title,
        exam: activeScope.exam,
        subject: activeScope.subject,
        year:
          activeScope.mode === 'pyq'
            ? activeScope.year
            : activeScope.mode === 'notes'
              ? 'Notes Quiz'
              : 'Practice',
        score: stats.examScore,
        maxScore: stats.maxScore,
        correct: stats.correct,
        wrong: stats.wrong,
        total: stats.total,
        elapsedSec,
      });
      autoSavedRef.current = true;
      setScoreSaved(true);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Could not save score.');
    } finally {
      setIsSavingScore(false);
    }
  };

  const handleAskFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = followUpInput.trim();
    if (!q) return;

    setIsAskingFollowUp(true);
    setFollowUpAnswer(null);
    try {
      const res = await fetch('/api/followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: activeScope.title,
          level: activeScope.exam,
          question: q,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not reach tutor.');
      }
      setFollowUpAnswer(data.answer);
    } catch (err) {
      setFollowUpAnswer(
        err instanceof Error ? err.message : 'Unable to answer right now. Please try again.'
      );
    } finally {
      setIsAskingFollowUp(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Competition Drill Controls */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Competitive Practice Drill
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {activeScope.title} ·{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                Score {stats.examScore}/{stats.maxScore}
              </span>
              {' · '}
              <span className="font-mono tabular-nums font-semibold text-emerald-700">
                {stats.correct} right
              </span>
              {' · '}
              <span className="font-mono tabular-nums font-semibold text-red-600">
                {stats.wrong} wrong
              </span>
              {' · '}
              <span className="font-mono tabular-nums text-slate-700">
                {stats.accuracyPct}% accuracy
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Live Drill Timer */}
            <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs">
              <Clock className="h-3.5 w-3.5 text-sky-600 shrink-0" aria-hidden="true" />
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {formatTimer(elapsedSec)}
              </span>
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                aria-label={timerRunning ? 'Pause drill timer' : 'Resume drill timer'}
                className="text-slate-500 hover:text-slate-900 transition-colors"
              >
                {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
            </div>

            {stats.answered > 0 && (
              <button
                type="button"
                onClick={handleResetQuiz}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
              >
                Reset Drill
              </button>
            )}

            <button
              type="button"
              onClick={handleGenerateMore}
              disabled={isGeneratingMore}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              {isGeneratingMore ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>{isGeneratingMore ? 'Generating…' : 'Generate 5 More'}</span>
            </button>
          </div>
        </div>

        {/* Exam, Subject, Year/Paper, Difficulty & Marking Options */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
                <span className="whitespace-nowrap">Exam</span>
                <select
                  aria-label="Quiz exam"
                  value={quizExam}
                  onChange={(e) => handleQuizExamChange(e.target.value as CompetitionTrack)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none min-h-[34px]"
                >
                  {COMPETITION_TRACKS.map((track) => (
                    <option key={track} value={track}>
                      {track}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
                <span className="whitespace-nowrap">Subject</span>
                <select
                  aria-label="Quiz subject"
                  value={quizSubject}
                  onChange={(e) => setQuizSubject(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none min-h-[34px]"
                >
                  {availableSubjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
                <span className="whitespace-nowrap">Paper</span>
                <select
                  aria-label="Quiz year or mode"
                  value={quizYear}
                  onChange={(e) => setQuizYear(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none min-h-[34px]"
                >
                  <option value="Topic Drill">Topic Drill</option>
                  {PYQ_YEARS.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr} PYQ
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!activePaper && activeScope.mode !== (activeNote ? 'notes' : 'topic') && (
                <button
                  type="button"
                  onClick={handleBackToTopicQuiz}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
                >
                  {activeNote ? 'Back to Notes Quiz' : 'Back to Topic Quiz'}
                </button>
              )}

              {onOpenPapers && !activePaper && !activeNote && (
                <button
                  type="button"
                  onClick={onOpenPapers}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
                >
                  Past Papers Archive
                </button>
              )}

              <button
                type="button"
                onClick={handleLoadSubjectQuiz}
                disabled={isLoadingSubjectQuiz}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[34px] disabled:opacity-60 ${
                  scopeChanged
                    ? 'bg-slate-900 text-white hover:bg-slate-800'
                    : 'border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                }`}
              >
                {isLoadingSubjectQuiz && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {isLoadingSubjectQuiz
                    ? 'Loading Quiz…'
                    : quizYear !== 'Topic Drill'
                      ? quizSubject === 'All Subjects'
                        ? `Load ${quizExam} ${quizYear} PYQ`
                        : `Load ${quizExam} ${quizYear} · ${quizSubject}`
                      : quizSubject === 'All Subjects'
                        ? `Start ${quizExam} Mix`
                        : `Start ${quizExam} · ${quizSubject}`}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
              {(['All', 'Concept Check', 'Application', 'Challenge'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setFilter(tier)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filter === tier
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>

            <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMarkingMode('negative')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  markingMode === 'negative'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                JEE / NEET (+4 / -1)
              </button>
              <button
                type="button"
                onClick={() => setMarkingMode('upsc')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  markingMode === 'upsc'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                UPSC (+2 / -0.67)
              </button>
              <button
                type="button"
                onClick={() => setMarkingMode('standard')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  markingMode === 'standard'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Standard (+1 / 0)
              </button>
            </div>
          </div>
        </div>
      </div>

      {quizError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {quizError}
        </div>
      )}

      {/* Main Quiz + Red Wrong Answers Column */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-8 space-y-6">
          {visibleQuestions.map((q, index) => {
            const selected = selectedOptions[q.id];
            const isChecked = Boolean(checkedIds[q.id]);
            const isCorrect = isChecked && selected === q.correctIndex;
            const isWrong = isChecked && selected !== q.correctIndex;
            const showHint = Boolean(revealedHints[q.id]);

            return (
              <article
                id={`quiz-q-${q.id}`}
                key={q.id}
                className={`rounded-xl border bg-white p-6 space-y-5 transition-colors ${
                  isWrong
                    ? 'border-red-400 ring-1 ring-red-200'
                    : isCorrect
                      ? 'border-emerald-300'
                      : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono tabular-nums font-semibold text-slate-800">
                      Question {String(index + 1).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{q.difficulty}</span>
                    {q.sourceTag && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">{q.sourceTag}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {markingLabels.scheme}
                    </span>
                  </div>

                  {isChecked && (
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        isCorrect ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {isCorrect ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>
                            Correct ({markingLabels.right})
                          </span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>
                            Wrong ({markingLabels.wrong})
                          </span>
                        </>
                      )}
                    </span>
                  )}
                </div>

                <h3 className="text-base sm:text-lg font-semibold leading-snug text-slate-900">
                  {q.question}
                </h3>

                <div className="grid grid-cols-1 gap-2.5">
                  {q.options.map((opt, optIdx) => {
                    const isPicked = selected === optIdx;
                    const isRightChoice = optIdx === q.correctIndex;
                    const isWrongPick = isChecked && isPicked && !isRightChoice;

                    let optionStyle =
                      'border-slate-200 bg-white text-slate-800 hover:border-sky-400 hover:bg-sky-50/40';
                    let letterStyle = 'text-slate-500';

                    if (isChecked) {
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
                        disabled={isChecked}
                        onClick={() => handleSelectOption(q.id, optIdx)}
                        className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${optionStyle}`}
                      >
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
                        {isChecked && isRightChoice && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0 mt-0.5">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span>Correct</span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {!isChecked && (
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedHints((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-sky-700 transition-colors"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>{showHint ? 'Hide Strategy Hint' : 'Show Strategy Hint'}</span>
                    </button>
                    <span className="text-xs text-slate-400">Select an option to grade</span>
                  </div>
                )}

                {showHint && !isChecked && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    <span className="font-semibold text-slate-900">Strategy Hint: </span>
                    {q.hint}
                  </div>
                )}

                {isChecked && (
                  <div
                    className={`rounded-lg border px-4 py-3.5 text-sm leading-relaxed ${
                      isCorrect
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                        : 'border-red-300 bg-red-50 text-red-950'
                    }`}
                  >
                    <span className="font-semibold">
                      {isCorrect ? 'Explanation: ' : 'Why that was wrong: '}
                    </span>
                    {q.explanation}
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {/* Dedicated Competitive Scoreboard & Red Wrong Answers Column */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-500">Exam Drill Scoreboard</h3>
              <span className="font-mono text-xs tabular-nums font-semibold text-slate-900">
                {stats.examScore} / {stats.maxScore} pts
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5">
                <p className="font-mono text-xl font-bold tabular-nums text-emerald-700">
                  {stats.correct}
                </p>
                <p className="text-[11px] font-medium text-emerald-800">Correct</p>
              </div>
              <div className="rounded-lg border border-red-300 bg-red-600 p-2.5 text-white">
                <p className="font-mono text-xl font-bold tabular-nums">{stats.wrong}</p>
                <p className="text-[11px] font-medium text-red-100">Wrong</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <p className="font-mono text-xl font-bold tabular-nums text-slate-800">
                  {stats.total - stats.answered}
                </p>
                <p className="text-[11px] font-medium text-slate-600">Left</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <span>Pace</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {stats.avgSecPerQ > 0 ? `${stats.avgSecPerQ}s/Q` : '--'}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Penalty</span>
                <span className="font-mono tabular-nums font-semibold text-red-600">
                  {stats.hasPenalty ? `-${stats.negativeLost}` : '0'}
                </span>
              </div>
            </div>

            {onSavePyqAttempt && stats.answered > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={handleSaveScore}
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
            )}
          </div>

          <div
            className={`rounded-xl border p-5 space-y-3 ${
              stats.wrongList.length > 0
                ? 'border-red-300 bg-red-50'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3
                className={`text-xs font-semibold ${
                  stats.wrongList.length > 0 ? 'text-red-800' : 'text-slate-500'
                }`}
              >
                Wrong Answers Review
              </h3>
              <span
                className={`font-mono text-xs tabular-nums font-semibold ${
                  stats.wrongList.length > 0 ? 'text-red-700' : 'text-slate-400'
                }`}
              >
                {stats.wrongList.length}
              </span>
            </div>

            {stats.wrongList.length === 0 ? (
              <p className="text-xs leading-relaxed text-slate-500">
                {stats.answered === 0
                  ? 'Any question you miss will appear here in red with the correct answer.'
                  : 'Zero mistakes so far. Missed questions appear here for quick error-log review.'}
              </p>
            ) : (
              <div className="space-y-3">
                {stats.wrongList.map(({ question, number, pickedIndex }) => (
                  <a
                    key={question.id}
                    href={`#quiz-q-${question.id}`}
                    className="block rounded-lg border border-red-300 bg-white p-3.5 space-y-2 hover:border-red-500 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold tabular-nums text-red-700">
                        Question {String(number).padStart(2, '0')}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600">
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {markingMode === 'standard' ? 'Wrong' : `Wrong (${markingLabels.wrong})`}
                        </span>
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-900 line-clamp-2">
                      {question.question}
                    </p>
                    <div className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs text-white">
                      <span className="font-semibold">Your answer ({String.fromCharCode(65 + pickedIndex)}): </span>
                      <span>{question.options[pickedIndex]}</span>
                    </div>
                    <div className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-900">
                      <span className="font-semibold">Correct ({String.fromCharCode(65 + question.correctIndex)}): </span>
                      <span>{question.options[question.correctIndex]}</span>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Follow-up Doubt Clarification */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Still unsure about a step or edge case?
          </h3>
          <p className="text-sm text-slate-600 mt-0.5">
            Ask a follow-up question about {activeScope.title} for a crisp shortcut or exam clarification.
          </p>
        </div>

        <form onSubmit={handleAskFollowUp} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={followUpInput}
            onChange={(e) => setFollowUpInput(e.target.value)}
            placeholder={`e.g., What is the fastest way to solve ${activeScope.title} questions?`}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none min-h-[44px]"
          />
          <button
            type="submit"
            disabled={isAskingFollowUp || !followUpInput.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            {isAskingFollowUp ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>Ask Coach</span>
          </button>
        </form>

        {followUpAnswer && (
          <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-4 text-sm leading-relaxed text-slate-800">
            {followUpAnswer}
          </div>
        )}
      </section>
    </div>
  );
};
