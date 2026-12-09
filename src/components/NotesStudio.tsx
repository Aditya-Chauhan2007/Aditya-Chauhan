import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  BookOpen,
  Camera,
  ClipboardCheck,
  Copy,
  Check,
  FileText,
  FileUp,
  Loader2,
  NotebookPen,
  Trash2,
  X,
} from 'lucide-react';
import {
  COMPETITION_TRACKS,
  CompetitionTrack,
  ConceptBundle,
  EXAM_SUBJECTS,
  NoteSourceType,
  PracticeQuestion,
  StudyNoteBundle,
} from '../types/concept';
import { FEATURED_TOPICS } from '../data/featuredTopics';
import { PyqAttemptRecord, SavedStudyNoteRecord } from '../firebase';
import { QuestionPractice } from './QuestionPractice';

interface NotesStudioProps {
  initialExam: CompetitionTrack;
  initialSourceType?: NoteSourceType;
  activeNote: StudyNoteBundle | null;
  savedNotes: SavedStudyNoteRecord[];
  isAuthenticated: boolean;
  onSelectNote: (note: StudyNoteBundle | null) => void;
  onSaveNote: (note: Omit<StudyNoteBundle, 'id'>) => Promise<SavedStudyNoteRecord | null>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onAppendNoteQuestions: (newQuestions: PracticeQuestion[]) => void;
  onSavePyqAttempt?: (
    attempt: Omit<PyqAttemptRecord, 'id' | 'ownerUid' | 'createdAtMs'>
  ) => Promise<void>;
  onBackHome: () => void;
  onOpenAuth: () => void;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const SAMPLE_WRITTEN_NOTES = `Faraday's Laws of Electromagnetic Induction:
1. First Law: Whenever magnetic flux (Φ = B·A·cosθ) linked with a closed circuit changes, an induced EMF is produced and persists only as long as the change continues.
2. Second Law: Magnitude of induced EMF e = -N (dΦ/dt). The negative sign (Lenz's Law) shows induced current always opposes the cause producing it (conservation of energy).
3. Motional EMF: A conductor of length L moving with velocity v perpendicular to magnetic field B develops EMF e = B·L·v.
4. Self-inductance L: Φ = L·I and induced EMF e = -L(dI/dt). Energy stored in inductor U = 1/2 L I^2.
5. Eddy currents cause heating losses in transformer cores; reduced by laminating the iron core.`;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sourceTypeLabel(type: NoteSourceType): string {
  if (type === 'pdf') return 'PDF Notes';
  if (type === 'photo') return 'Photo Scan';
  return 'Written Notes';
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export const NotesStudio: React.FC<NotesStudioProps> = ({
  initialExam,
  initialSourceType = 'text',
  activeNote,
  savedNotes,
  isAuthenticated,
  onSelectNote,
  onSaveNote,
  onDeleteNote,
  onAppendNoteQuestions,
  onSavePyqAttempt,
  onBackHome,
  onOpenAuth,
}) => {
  const [sourceType, setSourceType] = useState<NoteSourceType>(initialSourceType);
  const [title, setTitle] = useState('');
  const [noteText, setNoteText] = useState('');
  const [selectedExam, setSelectedExam] = useState<CompetitionTrack>(initialExam);
  const [selectedSubject, setSelectedSubject] = useState<string>('All Subjects');
  const [questionCount, setQuestionCount] = useState<number>(5);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [noteViewTab, setNoteViewTab] = useState<'quiz' | 'summary'>('quiz');
  const [isSavingToAccount, setIsSavingToAccount] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedDigest, setCopiedDigest] = useState(false);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSourceType(initialSourceType);
  }, [initialSourceType]);

  useEffect(() => {
    setNoteViewTab('quiz');
  }, [activeNote?.id]);

  // Create & revoke object URL safely for photo previews
  useEffect(() => {
    if (!selectedFile || !selectedFile.type.startsWith('image/')) {
      setPhotoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const availableSubjects = EXAM_SUBJECTS[selectedExam];

  const handleExamChange = (exam: CompetitionTrack) => {
    setSelectedExam(exam);
    const nextSubjects = EXAM_SUBJECTS[exam];
    if (!nextSubjects.includes(selectedSubject)) {
      setSelectedSubject('All Subjects');
    }
  };

  const acceptFile = (file: File, expectedMode: 'photo' | 'pdf') => {
    setError(null);
    if (file.size > MAX_FILE_BYTES) {
      setError(`"${file.name}" is ${formatBytes(file.size)}. Please upload a file under 10 MB.`);
      return;
    }

    if (expectedMode === 'pdf') {
      const isPdf =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        setError('Please select a valid .pdf document.');
        return;
      }
    } else {
      const isImage = file.type.startsWith('image/');
      if (!isImage) {
        setError('Please select a JPG, PNG, WEBP, or HEIC photo of your notes.');
        return;
      }
    }

    setSelectedFile(file);
  };

  // Support pasting an image directly from clipboard when in Photo mode (or auto-switch to Photo mode)
  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const pastedFile = item.getAsFile();
        if (pastedFile) {
          e.preventDefault();
          setSourceType('photo');
          acceptFile(pastedFile, 'photo');
          return;
        }
      }
    }
  };

  const handleSwitchSourceType = (next: NoteSourceType) => {
    setSourceType(next);
    setSelectedFile(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (sourceType === 'text' && noteText.trim().length < 20) {
      setError('Please paste or write at least a couple of sentences (20+ characters) of notes.');
      return;
    }
    if ((sourceType === 'photo' || sourceType === 'pdf') && !selectedFile) {
      setError(
        sourceType === 'pdf'
          ? 'Please choose or drop a PDF file of your notes first.'
          : 'Please choose, drop, or paste a photo of your notes first.'
      );
      return;
    }

    setIsGenerating(true);
    try {
      let fileBase64: string | undefined;
      let fileMimeType: string | undefined;

      if ((sourceType === 'photo' || sourceType === 'pdf') && selectedFile) {
        fileBase64 = await readFileAsBase64(selectedFile);
        fileMimeType =
          selectedFile.type || (sourceType === 'pdf' ? 'application/pdf' : 'image/jpeg');
      }

      const res = await fetch('/api/notes-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || undefined,
          sourceType,
          noteText: noteText.trim() || undefined,
          fileBase64,
          fileMimeType,
          exam: selectedExam,
          subject: selectedSubject,
          questionCount,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate quiz from your notes.');
      }

      const created = data.note as StudyNoteBundle;
      onSelectNote(created);

      // Automatically save to Firestore if the student is signed in
      if (isAuthenticated) {
        try {
          const saved = await onSaveNote({
            title: created.title,
            sourceType: created.sourceType,
            exam: created.exam,
            subject: created.subject,
            summary: created.summary,
            keyPoints: created.keyPoints,
            extractedText: created.extractedText,
            questions: created.questions,
          });
          if (saved) {
            onSelectNote(saved);
          }
        } catch (saveErr) {
          console.error('Could not save note automatically:', saveErr);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process your notes right now.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleManualSaveNote = async () => {
    if (!activeNote) return;
    if (!isAuthenticated) {
      onOpenAuth();
      return;
    }
    setIsSavingToAccount(true);
    try {
      const saved = await onSaveNote({
        title: activeNote.title,
        sourceType: activeNote.sourceType,
        exam: activeNote.exam,
        subject: activeNote.subject,
        summary: activeNote.summary,
        keyPoints: activeNote.keyPoints,
        extractedText: activeNote.extractedText,
        questions: activeNote.questions,
      });
      if (saved) {
        onSelectNote(saved);
      }
    } finally {
      setIsSavingToAccount(false);
    }
  };

  const handleDeleteSaved = async (noteId: string) => {
    setDeletingId(noteId);
    try {
      await onDeleteNote(noteId);
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyDigest = async () => {
    if (!activeNote) return;
    try {
      await navigator.clipboard.writeText(activeNote.extractedText);
      setCopiedDigest(true);
      window.setTimeout(() => setCopiedDigest(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const isSavedRecord = Boolean(
    activeNote && savedNotes.some((item) => item.id === activeNote.id)
  );

  // When solving an active Note Quiz
  if (activeNote) {
    const fallbackConcept: ConceptBundle = {
      ...FEATURED_TOPICS[0],
      id: activeNote.id,
      topic: activeNote.title,
      category: activeNote.subject,
      subject: activeNote.subject,
      level: activeNote.exam,
      questions: activeNote.questions,
    };

    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
        <div className="space-y-4 border-b border-slate-200 pb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectNote(null)}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Upload New Notes</span>
            </button>

            <div className="flex items-center gap-2">
              {isSavedRecord ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Saved to Account</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleManualSaveNote}
                  disabled={isSavingToAccount}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                >
                  {isSavingToAccount ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BookmarkCheck className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                  )}
                  <span>{isAuthenticated ? 'Save Notes & Quiz' : 'Sign In to Save'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{sourceTypeLabel(activeNote.sourceType)}</span>
              <span aria-hidden="true">·</span>
              <span>{activeNote.exam}</span>
              <span aria-hidden="true">·</span>
              <span>{activeNote.subject}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {activeNote.questions.length} questions
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {activeNote.title}
            </h1>
          </div>

          <div
            role="tablist"
            aria-label="Notes Study Views"
            className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={noteViewTab === 'quiz'}
              onClick={() => setNoteViewTab('quiz')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                noteViewTab === 'quiz'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ClipboardCheck className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>Quiz from Notes ({activeNote.questions.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={noteViewTab === 'summary'}
              onClick={() => setNoteViewTab('summary')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                noteViewTab === 'summary'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>Summary &amp; Extracted Notes</span>
            </button>
          </div>
        </div>

        {noteViewTab === 'quiz' ? (
          <QuestionPractice
            concept={fallbackConcept}
            activeNote={activeNote}
            isAuthenticated={isAuthenticated}
            onAppendQuestions={() => {}}
            onAppendNoteQuestions={onAppendNoteQuestions}
            onSavePyqAttempt={onSavePyqAttempt}
            onOpenAuth={onOpenAuth}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-6">
              <div className="space-y-2">
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  Revision Summary
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-slate-700">
                  {activeNote.summary}
                </p>
              </div>

              <div className="border-t border-slate-100 pt-5 space-y-3">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  High-Yield Takeaways from Your Notes
                </h3>
                <ul className="space-y-3">
                  {activeNote.keyPoints.map((point, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-800"
                    >
                      <span className="font-mono text-xs font-semibold tabular-nums text-sky-700 mt-0.5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span className="leading-relaxed">{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Extracted Notes Digest
                </h2>
                <button
                  type="button"
                  onClick={handleCopyDigest}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedDigest ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <div className="max-h-[460px] overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">
                {activeNote.extractedText}
              </div>
            </section>
          </div>
        )}
      </main>
    );
  }

  return (
    <main
      onPaste={handlePaste}
      className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-12"
    >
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
            Written Text · Note Photos · PDF Handouts
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Turn Your Notes into a Practice Quiz
          </h1>
          <p className="text-base text-slate-600 max-w-3xl leading-relaxed">
            Paste written notes, upload or paste a photo of handwritten or textbook pages, or upload a PDF. Clarify reads your material and generates a structured revision summary plus timed exam MCQs.
          </p>
        </div>
      </div>

      {/* Main Notes Composer */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
        {/* Source Type Segmented Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div
            role="tablist"
            aria-label="Note input format"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sourceType === 'text'}
              onClick={() => handleSwitchSourceType('text')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                sourceType === 'text'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <NotebookPen className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>Written / Paste Text</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceType === 'photo'}
              onClick={() => handleSwitchSourceType('photo')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                sourceType === 'photo'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>Photo of Notes</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceType === 'pdf'}
              onClick={() => handleSwitchSourceType('pdf')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                sourceType === 'pdf'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>PDF Document</span>
            </button>
          </div>

          {sourceType === 'text' && (
            <button
              type="button"
              onClick={() => {
                setTitle('Electromagnetic Induction Notes');
                setSelectedExam('JEE Main');
                setSelectedSubject('Physics');
                setNoteText(SAMPLE_WRITTEN_NOTES);
                setError(null);
              }}
              className="text-xs font-medium text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
            >
              Load Sample Physics Notes
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Exam, Subject, Title & Quiz Size */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Note Title (optional)</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="e.g., Electrostatics Ch. 2"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none min-h-[42px]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Exam Track</span>
              <select
                aria-label="Notes exam track"
                value={selectedExam}
                onChange={(e) => handleExamChange(e.target.value as CompetitionTrack)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none min-h-[42px]"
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
                aria-label="Notes subject"
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none min-h-[42px]"
              >
                {availableSubjects.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Quiz Length</span>
              <select
                aria-label="Notes quiz question count"
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none min-h-[42px]"
              >
                <option value={5}>5 Questions</option>
                <option value={8}>8 Questions</option>
                <option value={10}>10 Questions</option>
              </select>
            </label>
          </div>

          {/* Written Notes Area */}
          {sourceType === 'text' && (
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium text-slate-600">Paste or Write Your Notes</span>
                <span className="font-mono tabular-nums">{noteText.length} / 25,000 chars</span>
              </div>
              <textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                rows={9}
                maxLength={25000}
                placeholder="Paste your lecture notes, NCERT paragraphs, formulas, constitutional articles, or class summary here…"
                className="w-full rounded-xl border border-slate-300 bg-slate-50/40 p-4 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
            </label>
          )}

          {/* Photo Upload / Paste Dropzone */}
          {sourceType === 'photo' && (
            <div className="space-y-4">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) acceptFile(file, 'photo');
                  e.target.value = '';
                }}
              />

              {!selectedFile ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) acceptFile(file, 'photo');
                  }}
                  className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                    isDragging
                      ? 'border-sky-500 bg-sky-50/60'
                      : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
                  }`}
                >
                  <Camera className="mx-auto h-9 w-9 text-sky-600 mb-3" aria-hidden="true" />
                  <p className="font-display text-base font-semibold text-slate-900">
                    Drop a photo of your notes, or paste a screenshot (Ctrl+V)
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Supports handwritten notebook pages, whiteboard photos, or textbook snapshots (JPG, PNG, WEBP up to 10 MB)
                  </p>
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
                  >
                    <FileUp className="h-4 w-4 text-sky-600" aria-hidden="true" />
                    <span>Choose Photo</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    {photoPreviewUrl && (
                      <img
                        src={photoPreviewUrl}
                        alt="Uploaded study notes preview"
                        className="h-20 w-24 rounded-lg border border-slate-200 bg-white object-cover shrink-0"
                      />
                    )}
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {selectedFile.name}
                      </p>
                      <p className="font-mono text-xs tabular-nums text-slate-500">
                        {formatBytes(selectedFile.size)} · Ready to analyze
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    aria-label="Remove selected photo"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors shrink-0"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600">
                  Optional focus instruction or extra written context
                </span>
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  maxLength={2000}
                  placeholder="e.g., Focus questions on the reaction mechanisms at the bottom"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none min-h-[40px]"
                />
              </label>
            </div>
          )}

          {/* PDF Upload Dropzone */}
          {sourceType === 'pdf' && (
            <div className="space-y-4">
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) acceptFile(file, 'pdf');
                  e.target.value = '';
                }}
              />

              {!selectedFile ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) acceptFile(file, 'pdf');
                  }}
                  className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                    isDragging
                      ? 'border-sky-500 bg-sky-50/60'
                      : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
                  }`}
                >
                  <FileText className="mx-auto h-9 w-9 text-sky-600 mb-3" aria-hidden="true" />
                  <p className="font-display text-base font-semibold text-slate-900">
                    Drop your PDF notes or class handout here
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Supports PDF documents up to 10 MB (lecture slides, coaching sheets, NCERT chapters)
                  </p>
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
                  >
                    <FileUp className="h-4 w-4 text-sky-600" aria-hidden="true" />
                    <span>Choose PDF File</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-sky-600 shrink-0">
                      <FileText className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {selectedFile.name}
                      </p>
                      <p className="font-mono text-xs tabular-nums text-slate-500">
                        PDF · {formatBytes(selectedFile.size)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    aria-label="Remove selected PDF"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors shrink-0"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600">
                  Optional focus note (e.g., specific chapter or topic inside this PDF)
                </span>
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  maxLength={2000}
                  placeholder="e.g., Generate tricky assertion-reason and numerical MCQs from pages 1–3"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none min-h-[40px]"
                />
              </label>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              Generates a clean text summary + {questionCount} negative-marking MCQs directly from your material
            </p>
            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Reading Notes &amp; Building Quiz…</span>
                </>
              ) : (
                <>
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Generate Quiz from Notes</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Saved Notes Library */}
      {isAuthenticated ? (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-slate-200 pb-3">
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Your Saved Notes &amp; Quizzes
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {savedNotes.length} saved
            </span>
          </div>

          {savedNotes.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              Notes you analyze while signed in are automatically saved here so you can review the summary or retake the quiz anytime.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {savedNotes.map((note) => (
                <article
                  key={note.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex items-center gap-2 truncate">
                        <span>{sourceTypeLabel(note.sourceType)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{note.exam}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{note.subject}</span>
                      </div>
                      <button
                        type="button"
                        disabled={deletingId === note.id}
                        onClick={() => handleDeleteSaved(note.id)}
                        aria-label={`Delete ${note.title}`}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
                      >
                        {deletingId === note.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectNote(note)}
                      className="text-left block"
                    >
                      <h3 className="font-display text-lg font-semibold text-slate-900 hover:text-sky-700 transition-colors leading-snug">
                        {note.title}
                      </h3>
                    </button>

                    <p className="text-xs text-slate-600 line-clamp-2">{note.summary}</p>
                  </div>

                  <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      {note.questions.length} questions
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectNote(note)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
                    >
                      <span>Open Quiz &amp; Summary</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-slate-600">
            Sign in to save your uploaded note summaries and custom quizzes to your personal library.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0"
          >
            Sign In to Sync Notes
          </button>
        </section>
      )}
    </main>
  );
};
