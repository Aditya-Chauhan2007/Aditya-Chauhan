export type StudyLevel = 'Beginner' | 'High School' | 'Undergraduate';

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
  hint: string;
  explanation: string;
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
  level: StudyLevel;
  studyMinutes: number;
  tagline: string;
  summary: string;
  analogyTitle: string;
  analogy: string;
  coreFormulaLabel: string;
  coreFormula: string;
  stages: ConceptStage[];
  keyTerms: KeyTerm[];
  heroImage?: string;
  diagram: ConceptDiagram;
  videoScenes: VideoScene[];
  questions: PracticeQuestion[];
}
