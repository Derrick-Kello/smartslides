/**
 * Shared domain types for the learning engine.
 *
 * The knowledge layer (concepts + relationships) is the central representation.
 * Every other artifact (explanations, questions, sessions, mastery) derives from it.
 */

export type SourceRef = {
  materialId?: string;
  page?: number;
  section?: string;
};

export type Course = {
  id: string;
  name: string;
  code: string;
  level: string;
  examDate: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MaterialStatus =
  | "queued"
  | "extracting"
  | "chunking"
  | "concepts"
  | "relationships"
  | "questions"
  | "completed"
  | "failed";

export type Material = {
  id: string;
  courseId: string;
  fileName: string;
  pageCount: number;
  status: MaterialStatus;
  progress: number;
  error: string | null;
  createdAt: string;
};

/** Cognitive kind of a concept, used to pick an explanation strategy. */
export type ConceptKind =
  | "definition"
  | "algorithm"
  | "process"
  | "formula"
  | "theory"
  | "structure"
  | "case";

export type Concept = {
  id: string;
  courseId: string;
  name: string;
  kind: ConceptKind;
  oneLiner: string;
  definition: string;
  /** Intrinsic difficulty of the idea itself, 1 to 5. */
  difficulty: number;
  /** How likely this is to carry marks in the exam, 0 to 1. */
  importance: number;
  sourceRefs: SourceRef[];
  orderIndex: number;
};

export type RelationshipType =
  | "prerequisite_of"
  | "related_to"
  | "contrasts_with"
  | "example_of"
  | "part_of";

export type ConceptRelationship = {
  id: string;
  courseId: string;
  sourceConceptId: string;
  targetConceptId: string;
  type: RelationshipType;
  weight: number;
};

/** Explanation strategy, selected from the concept kind. */
export type ExplanationStrategy =
  | "ANALOGY_VISUAL"
  | "STEP_BY_STEP"
  | "WORKED_EXAMPLE"
  | "CONTRAST"
  | "FORMULA_DERIVATION"
  | "SCENARIO";

/** Layered explanation, per plan section 10. Each layer stands alone. */
export type Explanation = {
  conceptId: string;
  strategy: ExplanationStrategy;
  oneLiner: string;
  beginner: string;
  technical: string;
  workedExample: string;
  application: string;
  contrast: string;
  sourceRefs: SourceRef[];
};

export type QuestionType =
  | "mcq"
  | "true_false"
  | "short_answer"
  | "fill_blank"
  | "scenario"
  | "explain";

/**
 * Difficulty maps to a cognitive level, not to "how tricky the wording is".
 * 1 recognition, 2 recall, 3 understanding, 4 application, 5 analysis, 6 transfer.
 */
export type Difficulty = 1 | 2 | 3 | 4 | 5 | 6;

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  1: "Recognition",
  2: "Recall",
  3: "Understanding",
  4: "Application",
  5: "Analysis",
  6: "Transfer",
};

export type Question = {
  id: string;
  courseId: string;
  conceptId: string;
  type: QuestionType;
  difficulty: Difficulty;
  prompt: string;
  /** Present for mcq and true_false. */
  options: string[] | null;
  correctIndex: number | null;
  /** Present for short_answer, fill_blank and explain. */
  expectedAnswer: string | null;
  explanation: string;
  /**
   * For mcq, one entry per option naming the misconception that option encodes.
   * Empty string for the correct option. This is what turns a wrong answer into
   * a diagnosis instead of a red cross.
   */
  distractorMisconceptions: string[];
  sourceRefs: SourceRef[];
};

export type MasteryState =
  | "UNSEEN"
  | "FAMILIAR"
  | "DEVELOPING"
  | "STRONG"
  | "MASTERED"
  | "EXPERT";

export type Mastery = {
  conceptId: string;
  /** 0 to 1. */
  score: number;
  state: MasteryState;
  attempts: number;
  correctAttempts: number;
  /** Rolling mean of self-reported confidence, 0 to 1. */
  confidence: number;
  /** Consecutive correct answers, resets on a miss. */
  streak: number;
  /** Highest difficulty answered correctly. Guards against memorised definitions. */
  maxDifficultyCleared: number;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  /** Spaced repetition interval in days. */
  intervalDays: number;
  /** Spaced repetition ease factor. */
  ease: number;
  bossCleared: boolean;
};

export type Attempt = {
  id: string;
  courseId: string;
  conceptId: string;
  questionId: string;
  sessionId: string | null;
  answer: string;
  correct: boolean;
  /** 0 to 1, self-reported before the answer is graded. */
  confidence: number;
  responseTimeMs: number;
  difficulty: number;
  createdAt: string;
};

export type Misconception = {
  id: string;
  courseId: string;
  conceptId: string;
  label: string;
  /** 0 to 1, grows with repetition and decays when the learner answers correctly. */
  severity: number;
  observed: number;
  resolved: boolean;
  lastObservedAt: string;
};

export type SessionStepKind =
  | "warmup"
  | "learn"
  | "practice"
  | "challenge"
  | "boss";

export type SessionStep = {
  kind: SessionStepKind;
  conceptId: string;
  questionId: string | null;
};

export type SessionMode = "guided" | "review" | "boss" | "survival";

export type StudySession = {
  id: string;
  courseId: string;
  mode: SessionMode;
  steps: SessionStep[];
  cursor: number;
  xpEarned: number;
  /** Survival mode only. */
  livesLeft: number;
  startedAt: string;
  completedAt: string | null;
};

export type XpEventType =
  | "CORRECT_ANSWER"
  | "MISTAKE_CORRECTED"
  | "CONCEPT_MASTERED"
  | "REVIEW_COMPLETED"
  | "BOSS_DEFEATED"
  | "SESSION_COMPLETED"
  | "STREAK_EXTENDED";

export type XpEvent = {
  id: string;
  courseId: string;
  type: XpEventType;
  conceptId: string | null;
  xp: number;
  createdAt: string;
};

export type Achievement = {
  id: string;
  courseId: string;
  key: string;
  title: string;
  description: string;
  unlockedAt: string;
};

/** Graded result of a single answer, returned to the session player. */
export type Verdict = {
  correct: boolean;
  /** Short, plain verdict line. */
  headline: string;
  /** Why the correct answer is correct. */
  why: string;
  /** Named misconception when the answer was wrong, else null. */
  misconception: string | null;
  /** A tiny follow-up that checks the repaired understanding. */
  followUp: string | null;
  sourceRefs: SourceRef[];
};

export type PlanDay = {
  date: string;
  conceptIds: string[];
  reviewConceptIds: string[];
  focus: string;
  estimatedMinutes: number;
};

/**
 * A recommended YouTube channel / video / playlist for understanding one
 * concept. Generated per concept and cached, so it costs one model call the
 * first time and nothing after.
 */
export type ConceptResource = {
  id: string;
  conceptId: string;
  kind: "channel" | "video" | "playlist";
  title: string;
  url: string;
  /** Channel name, when the item is a video or playlist. */
  creator: string;
  /** Why this helps with this specific concept. */
  reason: string;
  /**
   * "web" means the recommendation is grounded in a real Google search with
   * current URLs. "knowledge" means it came from the model's own knowledge
   * (used when the search quota is exhausted).
   */
  source: "web" | "knowledge";
  createdAt: string;
};
