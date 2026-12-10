export type CompetitionTrack =
  | 'JEE Main'
  | 'NEET'
  | 'UPSC CSE'
  | 'GATE'
  | 'SSC / Banking'
  | 'Olympiad';

export type StudyLevel =
  | CompetitionTrack
  | 'Foundation'
  | 'JEE / STEM'
  | 'NEET / Bio'
  | 'Aptitude / GS'
  | 'Beginner'
  | 'High School'
  | 'Undergraduate';

export const COMPETITION_TRACKS: readonly CompetitionTrack[] = [
  'JEE Main',
  'NEET',
  'UPSC CSE',
  'GATE',
  'SSC / Banking',
  'Olympiad',
] as const;

export const EXAM_SUBJECTS: Record<CompetitionTrack, readonly string[]> = {
  'JEE Main': ['All Subjects', 'Physics', 'Chemistry', 'Mathematics'],
  NEET: ['All Subjects', 'Physics', 'Chemistry', 'Biology'],
  'UPSC CSE': [
    'All Subjects',
    'Polity',
    'Economy',
    'History',
    'Geography & Env',
    'Science & Tech',
    'CSAT',
  ],
  GATE: [
    'All Subjects',
    'CS & IT',
    'ECE',
    'Electrical',
    'Mechanical',
    'Engg Mathematics',
    'General Aptitude',
  ],
  'SSC / Banking': [
    'All Subjects',
    'Quantitative Aptitude',
    'Reasoning',
    'English',
    'General Awareness',
  ],
  Olympiad: ['All Subjects', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'Informatics'],
};

export function normalizeExamTrack(level: StudyLevel): CompetitionTrack {
  if ((COMPETITION_TRACKS as readonly string[]).includes(level)) {
    return level as CompetitionTrack;
  }
  if (level === 'NEET / Bio') return 'NEET';
  if (level === 'Aptitude / GS') return 'UPSC CSE';
  return 'JEE Main';
}

export const PYQ_YEARS = ['2024', '2023', '2022', '2021', '2020', '2019'] as const;
export type PyqYear = (typeof PYQ_YEARS)[number];

export type WorkspaceTab = 'overview' | 'image' | 'video' | 'practice';

export interface DiagramNode {
  id: string;
  label: string;
  sublabel: string;
  detail: string;
  x: number;
  y: number;
  tone: 'primary' | 'secondary' | 'accent' | 'neutral';
  shape: 'circle' | 'box' | 'hex';
}

export interface DiagramConnection {
  from: string;
  to: string;
  label: string;
  animated?: boolean;
}

export interface ConceptDiagram {
  title: string;
  subtitle: string;
  layoutType: 'flow' | 'cycle' | 'layers' | 'radial';
  nodes: DiagramNode[];
  connections: DiagramConnection[];
  legendNote: string;
}

export interface VideoScene {
  id: string;
  title: string;
  narration: string;
  caption: string;
  visualStyle: 'network' | 'wave' | 'cycle' | 'flow' | 'orbit' | 'bars';
  keyPoints: string[];
  equation?: string;
  accentColor: 'cobalt' | 'emerald' | 'amber';
  durationSec: number;
}

export interface PracticeQuestion {
  id: string;
  difficulty: 'Concept Check' | 'Application' | 'Challenge';
  question: string;
  options: string[];
  correctIndex: number;
  correctIndices?: number[];
  questionType?: 'single' | 'multiple';
  hint: string;
  explanation: string;
  sourceTag?: string;
  subject?: string;
}

export type QuestionAnswerMode = 'single' | 'mixed' | 'multiple';
export type MockDifficulty = 'Concept Check' | 'Application' | 'Challenge' | 'Mixed';
export type MockSourceMix = 'mixed' | 'pyq' | 'ai';

export interface MockTestBundle {
  id: string;
  title: string;
  exam: CompetitionTrack;
  subject: string;
  durationMinutes: number;
  answerMode: QuestionAnswerMode;
  difficulty: MockDifficulty;
  sourceMix: MockSourceMix;
  positiveMarks: number;
  negativeMarks: number;
  topicFocus?: string;
  questions: PracticeQuestion[];
}

export interface PreviousYearPaper {
  id: string;
  title: string;
  exam: CompetitionTrack;
  subject: string;
  year: string;
  shiftOrPaper: string;
  questions: PracticeQuestion[];
}

export interface ConceptStage {
  stepNumber: number;
  title: string;
  summary: string;
  takeaway: string;
}

export interface KeyTerm {
  term: string;
  definition: string;
}

export interface ConceptBundle {
  id: string;
  topic: string;
  category: string;
  subject?: string;
  level: StudyLevel;
  studyMinutes: number;
  examFocus?: string;
  tagline: string;
  summary: string;
  analogyTitle: string;
  analogy: string;
  shortcutMethod?: string;
  commonTrap?: string;
  coreFormulaLabel: string;
  coreFormula: string;
  stages: ConceptStage[];
  keyTerms: KeyTerm[];
  heroImage?: string;
  diagram: ConceptDiagram;
  videoScenes: VideoScene[];
  questions: PracticeQuestion[];
}

export type NoteSourceType = 'text' | 'photo' | 'pdf';

export interface StudyNoteBundle {
  id: string;
  title: string;
  sourceType: NoteSourceType;
  exam: CompetitionTrack;
  subject: string;
  summary: string;
  keyPoints: string[];
  extractedText: string;
  questions: PracticeQuestion[];
}

