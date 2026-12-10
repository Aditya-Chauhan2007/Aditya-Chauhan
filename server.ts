import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractReadableError(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    const nested = parsed?.error?.message;
    if (typeof nested === 'string' && nested.trim()) {
      return nested.trim();
    }
  } catch {
    // Not JSON; fall through
  }
  return raw;
}

function getErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'API key permission error. Please check your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit reached on Gemini API. Please wait a moment and try again.',
    };
  }
  if (raw.includes('not configured')) {
    return { status: 500, message: raw };
  }
  return { status: 500, message: extractReadableError(raw) || 'Unexpected server error.' };
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('400') || msg.includes('403') || msg.includes('API_KEY_INVALID')) {
        throw err;
      }
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 600 * (i + 1)));
      }
    }
  }
  throw lastError;
}

const overviewAndDiagramSchema = {
  type: Type.OBJECT,
  properties: {
    topic: { type: Type.STRING, description: 'Clean canonical title of the topic' },
    category: { type: Type.STRING, description: 'Academic discipline, e.g. Physics, Chemistry, Biology, Mathematics, Quantitative Aptitude' },
    studyMinutes: { type: Type.INTEGER, description: 'Estimated study duration in minutes (3 to 8)' },
    examFocus: { type: Type.STRING, description: 'Concise high-yield exam relevance label, e.g. High-Yield Numerical Core' },
    tagline: { type: Type.STRING, description: 'Single crisp 1-sentence hook explaining why this concept wins marks in competitive exams' },
    summary: { type: Type.STRING, description: 'Clear 2-3 sentence exam-ready core explanation tailored to the competitive track' },
    analogyTitle: { type: Type.STRING, description: 'Short title for the everyday intuition model' },
    analogy: { type: Type.STRING, description: 'Memorable real-world analogy helping a student lock in the mechanism quickly' },
    shortcutMethod: { type: Type.STRING, description: 'Fast problem-solving shortcut, dimensional check, or option-elimination trick for timed tests' },
    commonTrap: { type: Type.STRING, description: 'Most frequent exam trap or negative-marking mistake students make on this topic' },
    coreFormulaLabel: { type: Type.STRING, description: 'Label for the core principle or equation' },
    coreFormula: { type: Type.STRING, description: 'Concise high-yield equation, rule, or governing relationship' },
    stages: {
      type: Type.ARRAY,
      description: '3 progressive learning stages building from intuition to exam application',
      items: {
        type: Type.OBJECT,
        properties: {
          stepNumber: { type: Type.INTEGER },
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          takeaway: { type: Type.STRING },
        },
        required: ['stepNumber', 'title', 'summary', 'takeaway'],
      },
    },
    keyTerms: {
      type: Type.ARRAY,
      description: '4 essential high-yield concepts or boundary conditions with concise definitions',
      items: {
        type: Type.OBJECT,
        properties: {
          term: { type: Type.STRING },
          definition: { type: Type.STRING },
        },
        required: ['term', 'definition'],
      },
    },
    diagram: {
      type: Type.OBJECT,
      description: 'Structured spatial diagram with 5 well-spaced nodes and directional connections',
      properties: {
        title: { type: Type.STRING },
        subtitle: { type: Type.STRING },
        layoutType: { type: Type.STRING, description: 'One of: flow, cycle, layers, radial' },
        legendNote: { type: Type.STRING },
        nodes: {
          type: Type.ARRAY,
          description: '5 nodes positioned cleanly in x: 14..86 and y: 20..80 with no overlaps',
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              label: { type: Type.STRING, description: 'Short 1-3 word node label' },
              sublabel: { type: Type.STRING, description: 'Short 2-4 word role or value' },
              detail: { type: Type.STRING, description: '2-sentence exam-focused explanation shown when student clicks this node' },
              x: { type: Type.NUMBER, description: 'Horizontal percent 14 to 86' },
              y: { type: Type.NUMBER, description: 'Vertical percent 20 to 80' },
              tone: { type: Type.STRING, description: 'One of: primary, secondary, accent, neutral' },
              shape: { type: Type.STRING, description: 'One of: circle, box, hex' },
            },
            required: ['id', 'label', 'sublabel', 'detail', 'x', 'y', 'tone', 'shape'],
          },
        },
        connections: {
          type: Type.ARRAY,
          description: 'Directional edges connecting node ids',
          items: {
            type: Type.OBJECT,
            properties: {
              from: { type: Type.STRING },
              to: { type: Type.STRING },
              label: { type: Type.STRING, description: 'Short 1-3 word edge action or signal' },
              animated: { type: Type.BOOLEAN },
            },
            required: ['from', 'to', 'label', 'animated'],
          },
        },
      },
      required: ['title', 'subtitle', 'layoutType', 'nodes', 'connections', 'legendNote'],
    },
  },
  required: [
    'topic',
    'category',
    'studyMinutes',
    'examFocus',
    'tagline',
    'summary',
    'analogyTitle',
    'analogy',
    'shortcutMethod',
    'commonTrap',
    'coreFormulaLabel',
    'coreFormula',
    'stages',
    'keyTerms',
    'diagram',
  ],
};

const videoAndQuizSchema = {
  type: Type.OBJECT,
  properties: {
    videoScenes: {
      type: Type.ARRAY,
      description: '4 progressive animated explainer video scenes with spoken narration script',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING, description: 'Concise scene chapter title' },
          narration: { type: Type.STRING, description: 'Natural spoken voiceover script (30-42 words, conversational teacher tone)' },
          caption: { type: Type.STRING, description: 'Short 1-sentence on-screen subtitle' },
          visualStyle: { type: Type.STRING, description: 'One of: network, wave, cycle, flow, orbit, bars' },
          keyPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 or 3 crisp visual callout labels displayed in the animation',
          },
          equation: { type: Type.STRING, description: 'Optional compact formula or relationship string' },
          accentColor: { type: Type.STRING, description: 'One of: cobalt, emerald, amber' },
          durationSec: { type: Type.INTEGER, description: 'Estimated duration in seconds (10 to 14)' },
        },
        required: ['id', 'title', 'narration', 'caption', 'visualStyle', 'keyPoints', 'accentColor', 'durationSec'],
      },
    },
    questions: {
      type: Type.ARRAY,
      description: '5 multiple choice practice questions progressing from Concept Check to Challenge',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          difficulty: { type: Type.STRING, description: 'One of: Concept Check, Application, Challenge' },
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exactly 4 distinct answer choices',
          },
          correctIndex: { type: Type.INTEGER, description: '0-based index (0 to 3) of the correct option' },
          hint: { type: Type.STRING, description: 'Helpful guiding hint without giving away the answer' },
          explanation: { type: Type.STRING, description: 'Clear 2-sentence explanation of why the correct choice is right' },
        },
        required: ['id', 'difficulty', 'question', 'options', 'correctIndex', 'hint', 'explanation'],
      },
    },
  },
  required: ['videoScenes', 'questions'],
};

const quizOnlySchema = {
  type: Type.ARRAY,
  description: '5 brand new multiple-choice practice questions',
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING },
      difficulty: { type: Type.STRING, description: 'One of: Concept Check, Application, Challenge' },
      question: { type: Type.STRING },
      options: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      correctIndex: { type: Type.INTEGER },
      hint: { type: Type.STRING },
      explanation: { type: Type.STRING },
      sourceTag: { type: Type.STRING },
      subject: { type: Type.STRING },
    },
    required: ['id', 'difficulty', 'question', 'options', 'correctIndex', 'hint', 'explanation'],
  },
};

const notesQuizSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Concise 2-6 word title summarizing the uploaded notes' },
    subject: { type: Type.STRING, description: 'Academic subject of the notes' },
    summary: { type: Type.STRING, description: 'Clear 3-4 sentence revision summary synthesized directly from the student notes' },
    keyPoints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '4 to 6 high-yield takeaways, formulas, or definitions extracted directly from the notes',
    },
    extractedText: {
      type: Type.STRING,
      description: 'Clean structured text transcription/digest of the core facts, formulas, and definitions in the notes (up to 5000 chars)',
    },
    questions: {
      type: Type.ARRAY,
      description: 'Multiple-choice questions generated strictly from the provided notes',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          difficulty: { type: Type.STRING, description: 'One of: Concept Check, Application, Challenge' },
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exactly 4 answer choices',
          },
          correctIndex: { type: Type.INTEGER, description: '0-based index (0 to 3)' },
          hint: { type: Type.STRING },
          explanation: { type: Type.STRING },
          sourceTag: { type: Type.STRING },
          subject: { type: Type.STRING },
        },
        required: ['id', 'difficulty', 'question', 'options', 'correctIndex', 'hint', 'explanation'],
      },
    },
  },
  required: ['title', 'subject', 'summary', 'keyPoints', 'extractedText', 'questions'],
};

const mockTestSchema = {
  type: Type.ARRAY,
  description: 'Custom competitive-exam mock test questions matching requested count, answer type, difficulty, and source mix',
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING },
      questionType: {
        type: Type.STRING,
        description: 'Either "single" (exactly 1 correct option) or "multiple" (MSQ: 2 or 3 correct options)',
      },
      difficulty: { type: Type.STRING, description: 'One of: Concept Check, Application, Challenge' },
      question: { type: Type.STRING },
      options: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Exactly 4 distinct answer choices',
      },
      correctIndex: { type: Type.INTEGER, description: 'Primary 0-based index (0 to 3)' },
      correctIndices: {
        type: Type.ARRAY,
        items: { type: Type.INTEGER },
        description: 'Sorted 0-based indices (0 to 3) of ALL correct options: 1 index for single, 2 or 3 indices for multiple',
      },
      hint: { type: Type.STRING },
      explanation: {
        type: Type.STRING,
        description: 'Clear explanation verifying every correct option and why wrong options fail',
      },
      sourceTag: {
        type: Type.STRING,
        description: 'e.g. "PYQ · JEE Main 2023" when modeled on a previous year question, or "AI · Application" when freshly authored',
      },
      subject: { type: Type.STRING },
      originType: { type: Type.STRING, description: 'Either "pyq" or "ai"' },
    },
    required: [
      'id',
      'questionType',
      'difficulty',
      'question',
      'options',
      'correctIndex',
      'correctIndices',
      'hint',
      'explanation',
      'sourceTag',
      'subject',
      'originType',
    ],
  },
};

const explainCache = new Map<string, Record<string, unknown>>();
const narrateCache = new Map<string, { audioBase64: string; mimeType: string }>();
const pyqCache = new Map<string, Record<string, unknown>[]>();

function ensureWavBuffer(rawBytes: Buffer, mimeType?: string): { buffer: Buffer; mimeType: string } {
  if (rawBytes.length >= 4 && rawBytes.subarray(0, 4).toString('ascii') === 'RIFF') {
    return { buffer: rawBytes, mimeType: 'audio/wav' };
  }
  if (mimeType && !mimeType.includes('pcm') && !mimeType.includes('l16') && !mimeType.includes('L16')) {
    return { buffer: rawBytes, mimeType };
  }
  // Wrap headerless 24kHz mono 16-bit PCM into a standard WAV container
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + rawBytes.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(rawBytes.length, 40);
  return { buffer: Buffer.concat([header, rawBytes]), mimeType: 'audio/wav' };
}

const ALLOWED_NOTE_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const app = express();
app.use('/api/notes-quiz', express.json({ limit: '16mb' }));
app.use(express.json({ limit: '2mb' }));

app.post('/api/explain', async (req, res) => {
  try {
    const topicRaw = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const level = typeof req.body?.level === 'string' ? req.body.level.trim() : 'JEE Main';
    const subjectRaw = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const subject = subjectRaw && subjectRaw !== 'All Subjects' ? subjectRaw : '';

    if (!topicRaw) {
      res.status(400).json({ error: 'Please enter a topic to explain.' });
      return;
    }

    const cacheKey = `${topicRaw.toLowerCase()}::${level.toLowerCase()}::${subject.toLowerCase()}`;
    const cached = explainCache.get(cacheKey);
    if (cached) {
      res.json({
        ...cached,
        id: `topic-${Date.now()}`,
      });
      return;
    }

    const ai = getAiClient();
    const subjectClause = subject ? ` in the ${subject} subject` : '';
    const corePrompt = `Create a competitive-exam concept breakdown and 5-node spatial diagram for "${topicRaw}"${subjectClause} tailored specifically to the "${level}" exam track (e.g., JEE Main numericals/derivations, NEET NCERT precision, UPSC CSE Prelims/Mains policy & statement elimination, GATE engineering depth, SSC/Banking speed math, or Olympiad proof insight).
Rules:
- Highlight high-yield exam intuition, a practical time-saving shortcutMethod (formula trick, dimensional check, or statement-elimination rule), and a specific commonTrap that causes negative marks.
- Keep prose crisp, accurate, and easy to scan under time pressure.
- diagram.nodes: 5 nodes spaced cleanly (x: 14..86, y: 20..80, >= 20 units apart).`;

    const mediaPrompt = `Create a 4-scene animated explainer storyboard and 5 competitive-exam MCQs for "${topicRaw}" (${level} exam track${subject ? `, Subject: ${subject}` : ''}).
Rules:
- videoScenes: 4 progressive scenes (30-42 words of crisp coach voiceover each covering core mechanism, governing rule/formula, speed shortcut, and exam trap), picking visualStyle from network, wave, cycle, flow, orbit, bars.
- questions: 5 exam-pattern MCQs matching "${level}"${subject ? ` (${subject})` : ''} style (Concept Check, Application, Challenge) with realistic distractor traps, 0-3 correctIndex, subtle strategy hint, and crisp explanation.`;

    const [coreRes, mediaRes] = await Promise.all([
      withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: corePrompt,
          config: {
            systemInstruction:
              'You are Clarify, an elite competitive-exam mentor for JEE Main, NEET, UPSC CSE, GATE, SSC, and Olympiads who turns complex syllabus topics into high-yield mental models, speed tricks, and spatial diagrams.',
            responseMimeType: 'application/json',
            responseSchema: overviewAndDiagramSchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          },
        })
      ),
      withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: mediaPrompt,
          config: {
            systemInstruction:
              'You are Clarify, a competitive-exam video coach and problem-setter known for JEE/NEET/UPSC/GATE-caliber MCQs and trap-proof clarity.',
            responseMimeType: 'application/json',
            responseSchema: videoAndQuizSchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          },
        })
      ),
    ]);

    const coreParsed = JSON.parse((coreRes.text ?? '{}').trim());
    const mediaParsed = JSON.parse((mediaRes.text ?? '{}').trim());
    const bundle = {
      id: `topic-${Date.now()}`,
      level,
      ...(subject ? { subject } : {}),
      ...coreParsed,
      ...mediaParsed,
    };

    if (explainCache.size >= 100) {
      const oldestKey = explainCache.keys().next().value;
      if (oldestKey) explainCache.delete(oldestKey);
    }
    explainCache.set(cacheKey, bundle);

    res.json(bundle);
  } catch (err) {
    const { status, message } = getErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/narrate', async (req, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const voiceName = typeof req.body?.voice === 'string' ? req.body.voice : 'Kore';

    if (!text) {
      res.status(400).json({ error: 'Narration text is required.' });
      return;
    }

    const cacheKey = `${voiceName}::${text}`;
    const cachedAudio = narrateCache.get(cacheKey);
    if (cachedAudio) {
      res.json(cachedAudio);
      return;
    }

    const ai = getAiClient('v1beta');

    const synthesize = async (withMetadata: boolean) =>
      withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                withMetadata
                  ? {
                      text,
                      speechMetadata: {
                        style: 'Warm, clear, engaging science and math educator',
                      },
                    }
                  : {
                      text,
                    },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        })
      );

    let response;
    try {
      response = await synthesize(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('speechMetadata') || msg.includes('INVALID_ARGUMENT') || msg.includes('400')) {
        response = await synthesize(false);
      } else {
        throw err;
      }
    }

    const inlinePart = response.candidates?.[0]?.content?.parts?.find(
      (p) => p.inlineData?.data
    )?.inlineData;

    if (!inlinePart?.data) {
      res.status(502).json({ error: 'Audio synthesis did not return audio data.' });
      return;
    }

    const rawBytes = Buffer.from(inlinePart.data, 'base64');
    const wav = ensureWavBuffer(rawBytes, inlinePart.mimeType);
    const payload = {
      audioBase64: wav.buffer.toString('base64'),
      mimeType: wav.mimeType,
    };

    if (narrateCache.size >= 80) {
      const oldest = narrateCache.keys().next().value;
      if (oldest) narrateCache.delete(oldest);
    }
    narrateCache.set(cacheKey, payload);

    res.json(payload);
  } catch (err) {
    const { status, message } = getErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/practice', async (req, res) => {
  try {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const level = typeof req.body?.level === 'string' ? req.body.level.trim() : 'JEE Main';
    const subjectRaw = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const subject = subjectRaw && subjectRaw !== 'All Subjects' ? subjectRaw : '';
    const mode = req.body?.mode === 'subject' ? 'subject' : 'topic';
    const existingQuestions = Array.isArray(req.body?.existingQuestions)
      ? req.body.existingQuestions.slice(0, 12).join(' | ')
      : '';

    if (!topic && !subject) {
      res.status(400).json({ error: 'Topic or subject is required.' });
      return;
    }

    const ai = getAiClient();
    const prompt =
      mode === 'subject'
        ? `Generate 5 fresh, competitive-exam caliber MCQs for ${level}${subject ? ` — Subject: ${subject}` : ''} covering high-yield syllabus topics and commonly tested concepts.
Do NOT repeat these existing questions: ${existingQuestions || 'none'}.
Mix Concept Check, Application, and Challenge tiers with realistic exam distractors (unit traps, sign errors, statement traps, limiting cases). Each must have 4 options, 0-3 correctIndex, a fast-solving hint, and a crisp explanation.`
        : `Generate 5 fresh, competitive-exam caliber MCQs for "${topic}" (${level} exam pattern${subject ? `, Subject: ${subject}` : ''}).
Do NOT repeat these existing questions: ${existingQuestions || 'none'}.
Mix Concept Check, Application, and Challenge tiers with realistic exam distractors (unit traps, sign errors, statement traps, limiting cases). Each must have 4 options, 0-3 correctIndex, a fast-solving hint, and a crisp explanation.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: quizOnlySchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      })
    );

    const questions = JSON.parse((response.text ?? '[]').trim());
    res.json({ questions });
  } catch (err) {
    const { status, message } = getErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/pyq', async (req, res) => {
  try {
    const exam = typeof req.body?.exam === 'string' ? req.body.exam.trim() : 'JEE Main';
    const year = typeof req.body?.year === 'string' ? req.body.year.trim() : '2024';
    const subjectRaw = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const subject = subjectRaw && subjectRaw !== 'All Subjects' ? subjectRaw : '';
    const existingQuestions = Array.isArray(req.body?.existingQuestions)
      ? req.body.existingQuestions.slice(0, 12).join(' | ')
      : '';

    const cacheKey = `${exam.toLowerCase()}::${subject.toLowerCase()}::${year}::${existingQuestions ? 'more' : 'base'}`;
    if (!existingQuestions) {
      const cached = pyqCache.get(cacheKey);
      if (cached) {
        res.json({ questions: cached });
        return;
      }
    }

    const ai = getAiClient();
    const subjectText = subject ? ` — Subject: ${subject}` : ' across core exam subjects';
    const prompt = `Create a 5-question Previous Year Paper (PYQ) practice set modeled on ${exam} ${year}${subjectText}.
Rules:
- Represent authentic ${exam} ${year} exam difficulty, syllabus topics, numericals/statements, and trap distractors.
- Set "sourceTag" on every item to e.g. "${exam} ${year} · ${subject || 'Core'}" and "subject" to the specific subject name (e.g. "${subject || 'Physics'}").
- Do NOT repeat these questions: ${existingQuestions || 'none'}.
- Provide exactly 4 options, 0-3 correctIndex, a concise elimination hint, and a clear 2-sentence explanation.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          systemInstruction:
            'You are Clarify, an archive specialist and competitive-exam mentor for JEE Main, NEET, UPSC CSE, GATE, SSC, and Olympiads producing accurate previous-year-pattern paper questions and solutions.',
          responseMimeType: 'application/json',
          responseSchema: quizOnlySchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '[]').trim());
    if (Array.isArray(parsed) && parsed.length > 0 && !existingQuestions) {
      if (pyqCache.size >= 80) {
        const oldest = pyqCache.keys().next().value;
        if (oldest) pyqCache.delete(oldest);
      }
      pyqCache.set(cacheKey, parsed);
    }

    res.json({ questions: parsed });
  } catch (err) {
    const { status, message } = getErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/followup', async (req, res) => {
  try {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const level = typeof req.body?.level === 'string' ? req.body.level.trim() : 'JEE Main';
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';

    if (!topic || !question) {
      res.status(400).json({ error: 'Topic and follow-up question are required.' });
      return;
    }

    const ai = getAiClient();
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Topic: ${topic} (Exam Track: ${level})\nAspirant Doubt: ${question}\n\nResolve this doubt clearly in 3-5 concise sentences, highlighting any exam shortcut or negative-marking pitfall if relevant.`,
        config: {
          systemInstruction:
            'You are an expert competitive-exam coach (JEE, NEET, UPSC, GATE, SSC). Answer directly and accurately without filler or markdown clutter.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      })
    );

    res.json({ answer: (response.text ?? '').trim() });
  } catch (err) {
    const { status, message } = getErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/notes-quiz', async (req, res) => {
  try {
    const rawSourceType = typeof req.body?.sourceType === 'string' ? req.body.sourceType.trim() : 'text';
    const sourceType: 'text' | 'photo' | 'pdf' =
      rawSourceType === 'photo' || rawSourceType === 'pdf' ? rawSourceType : 'text';

    const customTitle = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
    const noteText = typeof req.body?.noteText === 'string' ? req.body.noteText.trim().slice(0, 25000) : '';
    const exam = typeof req.body?.exam === 'string' ? req.body.exam.trim().slice(0, 40) : 'JEE Main';
    const subjectRaw = typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 60) : '';
    const subject = subjectRaw && subjectRaw !== 'All Subjects' ? subjectRaw : '';
    const rawCount = Number(req.body?.questionCount);
    const questionCount = Number.isFinite(rawCount)
      ? Math.min(10, Math.max(5, Math.round(rawCount)))
      : 5;

    let fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64.trim() : '';
    let fileMimeType =
      typeof req.body?.fileMimeType === 'string' ? req.body.fileMimeType.trim().toLowerCase() : '';
    if (fileMimeType === 'image/jpg') {
      fileMimeType = 'image/jpeg';
    }

    if (fileBase64.startsWith('data:')) {
      const commaIdx = fileBase64.indexOf(',');
      if (commaIdx !== -1) {
        fileBase64 = fileBase64.slice(commaIdx + 1).trim();
      }
    }

    const parts: Array<
      | { inlineData: { mimeType: string; data: string } }
      | { text: string }
    > = [];

    if (sourceType === 'photo' || sourceType === 'pdf') {
      if (!fileBase64 || !fileMimeType) {
        res.status(400).json({
          error:
            sourceType === 'pdf'
              ? 'Please upload a PDF file of your notes.'
              : 'Please upload or paste a photo of your notes.',
        });
        return;
      }
      if (sourceType === 'pdf' && fileMimeType !== 'application/pdf') {
        res.status(400).json({ error: 'Only PDF files (.pdf) are supported in PDF mode.' });
        return;
      }
      if (sourceType === 'photo' && !ALLOWED_NOTE_IMAGE_MIMES.has(fileMimeType)) {
        res.status(400).json({
          error: 'Unsupported image format. Please use JPG, PNG, WEBP, or HEIC.',
        });
        return;
      }
      // Enforce ~10 MB decoded limit (~14M base64 chars)
      if (fileBase64.length > 14_000_000) {
        res.status(400).json({ error: 'Uploaded file is too large. Please keep files under 10 MB.' });
        return;
      }

      parts.push({
        inlineData: {
          mimeType: fileMimeType,
          data: fileBase64,
        },
      });
    } else if (noteText.length < 20) {
      res.status(400).json({
        error: 'Please paste or write at least a couple of sentences (20+ characters) of notes.',
      });
      return;
    }

    const promptLines = [
      `Analyze the student's ${sourceType === 'pdf' ? 'PDF document' : sourceType === 'photo' ? 'note photo/scan' : 'written study notes'} and generate a clean revision summary plus ${questionCount} competitive-exam MCQs (${exam} track${subject ? `, Subject: ${subject}` : ''}).`,
      customTitle ? `Suggested title from student: "${customTitle}".` : '',
      noteText ? `Student written notes / focus instructions:\n"""\n${noteText}\n"""` : '',
      `Rules:
- Read every readable formula, definition, date, article, reaction, or diagram label in the notes accurately.
- Ground all keyPoints and all ${questionCount} questions strictly in the content of these notes (plus standard ${exam}-level reasoning/distractors around them).
- extractedText: provide a crisp, readable text transcription/digest of the notes (up to 5000 chars) so the student can revise or generate extra questions later.
- keyPoints: 4 to 6 concise, high-yield bullet takeaways.
- questions: ${questionCount} MCQs mixing Concept Check, Application, and Challenge tiers with exactly 4 options each, 0-3 correctIndex, strategy hint, and 2-sentence explanation.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    parts.push({ text: promptLines });

    const ai = getAiClient();
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction:
            'You are Clarify, an expert competitive-exam study assistant. You transcribe student PDFs, handwritten/book photos, and pasted notes cleanly and turn them into high-yield summaries and exam-caliber MCQs.',
          responseMimeType: 'application/json',
          responseSchema: notesQuizSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      title?: string;
      subject?: string;
      summary?: string;
      keyPoints?: string[];
      extractedText?: string;
      questions?: Array<Record<string, unknown>>;
    };

    const finalTitle = (customTitle || parsed.title || 'Study Notes').trim().slice(0, 140);
    const finalSubject = (subject || parsed.subject || 'General').trim().slice(0, 60);
    const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
    const formattedQuestions = rawQuestions.map((q, idx) => ({
      ...q,
      id: `noteq-${Date.now()}-${idx}`,
      sourceTag: `From Notes · ${finalTitle}`,
      subject: typeof q.subject === 'string' && q.subject.trim() ? q.subject : finalSubject,
    }));

    if (formattedQuestions.length === 0) {
      res.status(422).json({
        error: 'Could not extract enough readable content from these notes to build a quiz. Please check image clarity or add more text.',
      });
      return;
    }

    res.json({
      note: {
        id: `note-${Date.now()}`,
        title: finalTitle,
        sourceType,
        exam,
        subject: finalSubject,
        summary: (parsed.summary || 'Revision summary generated from your notes.').trim().slice(0, 2400),
        keyPoints:
          Array.isArray(parsed.keyPoints) && parsed.keyPoints.length > 0
            ? parsed.keyPoints.slice(0, 8)
            : ['Review your extracted notes summary and practice questions below.'],
        extractedText: (parsed.extractedText || noteText || parsed.summary || finalTitle)
          .trim()
          .slice(0, 7500),
        questions: formattedQuestions,
      },
    });
  } catch (err) {
    const { status, message } = getErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/notes-quiz/more', async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : 'Study Notes';
    const exam = typeof req.body?.exam === 'string' ? req.body.exam.trim().slice(0, 40) : 'JEE Main';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 60) : 'General';
    const extractedText =
      typeof req.body?.extractedText === 'string' ? req.body.extractedText.trim().slice(0, 8000) : '';
    const existingQuestions = Array.isArray(req.body?.existingQuestions)
      ? req.body.existingQuestions.slice(0, 12).join(' | ')
      : '';

    if (!extractedText) {
      res.status(400).json({ error: 'Note digest is required to generate more questions.' });
      return;
    }

    const ai = getAiClient();
    const prompt = `Generate 5 brand new ${exam} (${subject}) MCQs strictly from the student's study notes below (${title}).
Do NOT repeat these existing questions: ${existingQuestions || 'none'}.
Set "sourceTag" on every question to "From Notes · ${title}" and "subject" to "${subject}".
Provide exactly 4 options, 0-3 correctIndex, a subtle strategy hint, and a crisp 2-sentence explanation.

Notes Content:
"""
${extractedText}
"""`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are Clarify, generating fresh non-duplicate exam questions strictly grounded in the student notes provided.',
          responseMimeType: 'application/json',
          responseSchema: quizOnlySchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '[]').trim());
    const stamped = Array.isArray(parsed)
      ? parsed.map((q: Record<string, unknown>, idx: number) => ({
          ...q,
          id: `noteq-more-${Date.now()}-${idx}`,
          sourceTag: `From Notes · ${title}`,
          subject: typeof q.subject === 'string' && q.subject.trim() ? q.subject : subject,
        }))
      : [];

    res.json({ questions: stamped });
  } catch (err) {
    const { status, message } = getErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

const VALID_MOCK_EXAMS = new Set([
  'JEE Main',
  'NEET',
  'UPSC CSE',
  'GATE',
  'SSC / Banking',
  'Olympiad',
]);

app.post('/api/mock-test', async (req, res) => {
  try {
    const examRaw = typeof req.body?.exam === 'string' ? req.body.exam.trim() : 'JEE Main';
    const exam = VALID_MOCK_EXAMS.has(examRaw) ? examRaw : 'JEE Main';
    const subjectRaw = typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 60) : '';
    const subject = subjectRaw && subjectRaw !== 'All Subjects' ? subjectRaw : '';
    const topicFocus =
      typeof req.body?.topicFocus === 'string' ? req.body.topicFocus.trim().slice(0, 140) : '';

    const rawCount = Number(req.body?.questionCount);
    const questionCount = Number.isFinite(rawCount)
      ? Math.min(25, Math.max(1, Math.round(rawCount)))
      : 10;

    const answerModeRaw = typeof req.body?.answerMode === 'string' ? req.body.answerMode.trim() : 'mixed';
    const answerMode: 'single' | 'mixed' | 'multiple' =
      answerModeRaw === 'single' || answerModeRaw === 'multiple' ? answerModeRaw : 'mixed';

    const difficultyRaw = typeof req.body?.difficulty === 'string' ? req.body.difficulty.trim() : 'Mixed';
    const difficulty =
      difficultyRaw === 'Concept Check' ||
      difficultyRaw === 'Application' ||
      difficultyRaw === 'Challenge'
        ? difficultyRaw
        : 'Mixed';

    const sourceMixRaw = typeof req.body?.sourceMix === 'string' ? req.body.sourceMix.trim() : 'mixed';
    const sourceMix: 'mixed' | 'pyq' | 'ai' =
      sourceMixRaw === 'pyq' || sourceMixRaw === 'ai' ? sourceMixRaw : 'mixed';

    const existingQuestions = Array.isArray(req.body?.existingQuestions)
      ? req.body.existingQuestions
          .filter((q: unknown): q is string => typeof q === 'string' && q.trim().length > 0)
          .slice(0, 15)
          .join(' | ')
      : '';

    const answerInstruction =
      answerMode === 'single'
        ? '- Every question MUST have questionType: "single" with EXACTLY ONE correct option (correctIndices must have length 1).'
        : answerMode === 'multiple'
          ? '- Every question MUST have questionType: "multiple" (One-or-more-than-one correct MSQ style, e.g. "Which of the following statements/expressions are correct?"). Each question MUST have 2 or 3 strictly true options listed in correctIndices (length 2 or 3).'
          : `- Mix Single Choice and Multiple Correct (MSQ) questions: roughly half with questionType: "single" (exactly 1 correct option) and half with questionType: "multiple" (2 or 3 strictly correct options in correctIndices). Clearly phrase MSQ questions so students know multiple options can apply.`;

    const difficultyInstruction =
      difficulty === 'Mixed'
        ? '- Mix Concept Check, Application, and Challenge difficulties evenly.'
        : `- Keep ALL questions at the "${difficulty}" tier (set difficulty: "${difficulty}").`;

    const sourceInstruction =
      sourceMix === 'pyq'
        ? `- Modeled strictly on authentic ${exam} Previous Year Questions (2019-2024). Set originType: "pyq" and sourceTag to e.g. "PYQ · ${exam} 2023".`
        : sourceMix === 'ai'
          ? `- Author 100% fresh, original AI-generated ${exam}-caliber questions testing deeper intuition and traps. Set originType: "ai" and sourceTag to e.g. "AI Generated · ${subject || exam}".`
          : `- Blend ~50% Previous Year Questions (originType: "pyq", sourceTag: "PYQ · ${exam} 2022/2023/2024") and ~50% fresh original AI-crafted exam questions (originType: "ai", sourceTag: "AI Generated · ${subject || exam}").`;

    const prompt = `Create ${questionCount} competitive-exam mock test questions for ${exam}${subject ? ` — Subject: ${subject}` : ' across core syllabus subjects'}${topicFocus ? ` (Chapter / Topic Focus: ${topicFocus})` : ''}.

Strict Rules:
${answerInstruction}
${difficultyInstruction}
${sourceInstruction}
- Provide exactly 4 distinct options per question.
- Set correctIndices to the sorted 0-based indices (each 0..3) of ALL correct choices, and set correctIndex to correctIndices[0].
- Do NOT repeat any of these existing questions: ${existingQuestions || 'none'}.
- Provide a concise strategy hint and a clear explanation covering why the right option(s) hold and why the distractors are wrong.`;

    const ai = getAiClient();
    const generateWithModel = (modelName: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite') =>
      withRetry(() =>
        ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            systemInstruction:
              'You are Clarify, an expert competitive-exam mock test setter for JEE Main/Advanced, NEET, UPSC CSE, GATE, SSC, and Olympiads. You craft rigorous single-choice and multiple-correct (MSQ) questions modeled on real past papers and fresh conceptual variations.',
            responseMimeType: 'application/json',
            responseSchema: mockTestSchema,
            thinkingConfig: {
              thinkingLevel:
                modelName === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
            },
          },
        })
      );

    let response;
    try {
      response = await generateWithModel('gemini-4-hydrogen');
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (
        msg.includes('high demand') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('503') ||
        msg.includes('429')
      ) {
        response = await generateWithModel('gemini-3.5-flash-lite');
      } else {
        throw primaryErr;
      }
    }

    const rawParsed = JSON.parse((response.text ?? '[]').trim());
    const rawList = Array.isArray(rawParsed) ? rawParsed : [];

    const normalizedQuestions = rawList
      .slice(0, questionCount)
      .map((item: Record<string, unknown>, idx: number) => {
        const rawOptions = Array.isArray(item.options)
          ? item.options
              .map((o) => (typeof o === 'string' ? o.trim() : String(o ?? '').trim()))
              .filter(Boolean)
          : [];
        while (rawOptions.length < 4) {
          rawOptions.push(`Option ${String.fromCharCode(65 + rawOptions.length)}`);
        }
        const options = rawOptions.slice(0, 4);

        const rawMulti = Array.isArray(item.correctIndices) ? item.correctIndices : [];
        const uniqueValid = Array.from(
          new Set(
            rawMulti
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n >= 0 && n <= 3)
          )
        ).sort((a, b) => a - b);

        const fallbackSingle =
          Number.isInteger(Number(item.correctIndex)) &&
          Number(item.correctIndex) >= 0 &&
          Number(item.correctIndex) <= 3
            ? Number(item.correctIndex)
            : 0;

        const cleanIndices = uniqueValid.length > 0 ? uniqueValid : [fallbackSingle];
        const finalType: 'single' | 'multiple' =
          answerMode === 'single'
            ? 'single'
            : cleanIndices.length > 1
              ? 'multiple'
              : 'single';
        const finalIndices = finalType === 'single' ? [cleanIndices[0]] : cleanIndices;

        const rawDiff = typeof item.difficulty === 'string' ? item.difficulty.trim() : '';
        const finalDiff: 'Concept Check' | 'Application' | 'Challenge' =
          rawDiff === 'Concept Check' || rawDiff === 'Application' || rawDiff === 'Challenge'
            ? rawDiff
            : difficulty !== 'Mixed'
              ? difficulty
              : 'Application';

        const originTag =
          typeof item.sourceTag === 'string' && item.sourceTag.trim()
            ? item.sourceTag.trim().slice(0, 80)
            : item.originType === 'pyq' || sourceMix === 'pyq'
              ? `PYQ · ${exam}`
              : `AI Generated · ${subject || exam}`;

        return {
          id: `mockq-${Date.now()}-${idx}`,
          questionType: finalType,
          difficulty: finalDiff,
          question:
            typeof item.question === 'string' && item.question.trim()
              ? item.question.trim()
              : `Question ${idx + 1}`,
          options,
          correctIndex: finalIndices[0],
          correctIndices: finalIndices,
          hint:
            typeof item.hint === 'string' && item.hint.trim()
              ? item.hint.trim()
              : 'Check boundary conditions and eliminate inconsistent statements first.',
          explanation:
            typeof item.explanation === 'string' && item.explanation.trim()
              ? item.explanation.trim()
              : 'Review the governing principle and verify each option against the question stem.',
          sourceTag: originTag,
          subject:
            typeof item.subject === 'string' && item.subject.trim()
              ? item.subject.trim().slice(0, 60)
              : subject || exam,
        };
      });

    if (normalizedQuestions.length === 0) {
      res.status(502).json({ error: 'No mock test questions were generated. Please try again.' });
      return;
    }

    res.json({ questions: normalizedQuestions });
  } catch (err) {
    const { status, message } = getErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Clarify server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
