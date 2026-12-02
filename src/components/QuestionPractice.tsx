import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  HelpCircle,
  Loader2,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import { ConceptBundle, PracticeQuestion } from '../types/concept';

interface QuestionPracticeProps {
  concept: ConceptBundle;
  onAppendQuestions: (newQuestions: PracticeQuestion[]) => void;
}

type DifficultyFilter = 'All' | PracticeQuestion['difficulty'];

export const QuestionPractice: React.FC<QuestionPracticeProps> = ({
  concept,
  onAppendQuestions,
}) => {
  const [filter, setFilter] = useState<DifficultyFilter>('All');
  const [selectedOptions, setSelectedOptions] = useState<Record<string, number>>({});
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [isGeneratingMore, setIsGeneratingMore] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  // Follow-up Tutor Q&A
  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpAnswer, setFollowUpAnswer] = useState<string | null>(null);
  const [isAskingFollowUp, setIsAskingFollowUp] = useState(false);

  const visibleQuestions = useMemo(() => {
    if (filter === 'All') return concept.questions;
    return concept.questions.filter((q) => q.difficulty === filter);
  }, [concept.questions, filter]);

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    let wrong = 0;
    const wrongList: Array<{ question: PracticeQuestion; number: number; pickedIndex: number }> = [];
    concept.questions.forEach((q, idx) => {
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
    return { answered, correct, wrong, wrongList, total: concept.questions.length };
  }, [concept.questions, checkedIds, selectedOptions]);

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    if (checkedIds[questionId]) return;
    setSelectedOptions((prev) => ({ ...prev, [questionId]: optionIdx }));
    setCheckedIds((prev) => ({ ...prev, [questionId]: true }));
  };

  const handleResetQuiz = () => {
    setSelectedOptions({});
    setCheckedIds({});
    setRevealedHints({});
  };

  const handleGenerateMore = async () => {
    setIsGeneratingMore(true);
    setQuizError(null);
    try {
      const res = await fetch('/api/practice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: concept.topic,
          level: concept.level,
          existingQuestions: concept.questions.map((q) => q.question),
        }),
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
        onAppendQuestions(stamped);
      }
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Could not load extra questions.');
    } finally {
      setIsGeneratingMore(false);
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
          topic: concept.topic,
          level: concept.level,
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
      {/* Header & Score Summary */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Practice Questions
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Test your grasp of {concept.topic} ·{' '}
            <span className="font-mono tabular-nums font-semibold text-emerald-700">
              {stats.correct} correct
            </span>
            {' · '}
            <span className="font-mono tabular-nums font-semibold text-red-600">
              {stats.wrong} wrong
            </span>
            {' · '}
            <span className="font-mono tabular-nums text-slate-700">
              {stats.answered}/{stats.total} answered
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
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

          {stats.answered > 0 && (
            <button
              type="button"
              onClick={handleResetQuiz}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              Reset Answers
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
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular-nums font-semibold text-slate-800">
                      Question {String(index + 1).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{q.difficulty}</span>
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
                          <span>Correct Answer</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Wrong Answer</span>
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
                      <span>{showHint ? 'Hide Hint' : 'Show Hint'}</span>
                    </button>
                    <span className="text-xs text-slate-400">Select an option to check</span>
                  </div>
                )}

                {showHint && !isChecked && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    <span className="font-semibold text-slate-900">Hint: </span>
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

        {/* Dedicated Score & Red Wrong Answers Column */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-xs font-semibold text-slate-500">Live Quiz Scoreboard</h3>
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
                  : 'Zero mistakes so far. Missed questions appear here for quick review.'}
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
                        <span>Wrong</span>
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
            Still unsure about a step?
          </h3>
          <p className="text-sm text-slate-600 mt-0.5">
            Ask a follow-up question about {concept.topic} for a quick plain-language explanation.
          </p>
        </div>

        <form onSubmit={handleAskFollowUp} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={followUpInput}
            onChange={(e) => setFollowUpInput(e.target.value)}
            placeholder={`e.g., Why does ${concept.topic} matter in real life?`}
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
            <span>Ask Tutor</span>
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
