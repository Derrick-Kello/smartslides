import { generateJson, generateText, asSourceEvidence, clampText } from "./gemini";
import type {
  Concept,
  ConceptKind,
  Difficulty,
  Explanation,
  ExplanationStrategy,
  Question,
  QuestionType,
  RelationshipType,
  SourceRef,
  Verdict,
} from "@/lib/types";

/**
 * Specialised generators, one per artifact. Each owns a strict output schema,
 * a versioned prompt, and its own quality rules. A single mega-prompt over a
 * whole PDF is exactly the failure mode this replaces.
 *
 * Prompt versions are recorded on the generated rows so a regression can be
 * traced back to the prompt that produced it.
 */
export const PROMPT_VERSIONS = {
  concepts: "concepts.v1",
  relationships: "relationships.v1",
  explanation: "explanation.v1",
  questions: "questions.v1",
  boss: "boss.v1",
  grade: "grade.v1",
  tutor: "tutor.v1",
} as const;

const CONCEPT_KINDS: ConceptKind[] = [
  "definition",
  "algorithm",
  "process",
  "formula",
  "theory",
  "structure",
  "case",
];

const DESIGNER_ROLE =
  "You are an exam-focused educational content designer. Your only goal is to " +
  "help a student understand and retain the material well enough to answer " +
  "unseen exam questions about it. You never invent facts that are not " +
  "supported by the supplied material.";

/* ---------------------------------------------------------------- concepts */

type RawConcept = {
  name: string;
  kind: string;
  one_liner: string;
  definition: string;
  difficulty: number;
  importance: number;
  page: number | null;
  section: string;
};

const conceptsSchema = {
  type: "object",
  properties: {
    concepts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          kind: { type: "string", enum: CONCEPT_KINDS },
          one_liner: { type: "string" },
          definition: { type: "string" },
          difficulty: { type: "integer", minimum: 1, maximum: 5 },
          importance: { type: "number", minimum: 0, maximum: 1 },
          page: { type: ["integer", "null"] },
          section: { type: "string" },
        },
        required: [
          "name",
          "kind",
          "one_liner",
          "definition",
          "difficulty",
          "importance",
          "page",
          "section",
        ],
      },
    },
  },
  required: ["concepts"],
};

export type ExtractedConcept = Omit<
  Concept,
  "id" | "courseId" | "orderIndex"
> & { sourceRefs: SourceRef[] };

export async function extractConcepts(
  materialText: string,
  context: { courseName: string; level: string; materialId: string }
): Promise<ExtractedConcept[]> {
  const result = await generateJson<{ concepts: RawConcept[] }>({
    tier: "standard",
    schema: conceptsSchema,
    system: DESIGNER_ROLE,
    maxOutputTokens: 16384,
    prompt: `Course: ${context.courseName} (${context.level})

${asSourceEvidence(clampText(materialText, 120_000))}

Extract the teachable concepts a student must hold in their head to pass an exam on this material.

Rules:
- One concept per distinct idea. Do not split a single idea across entries, and do not merge two ideas into one.
- Skip administrivia: course policies, reading lists, lecturer contact details, title pages.
- "definition" is a short, exam-usable definition in your own words, grounded in the material.
- "one_liner" is a single sentence a student could recall under time pressure.
- "difficulty" 1 to 5 is how hard the idea itself is, not how long the section was.
- "importance" 0 to 1 is how likely this is to carry marks, judged from emphasis, repetition, worked examples and stated learning outcomes.
- "page" is the page number the concept is taught on if the material carries page markers, otherwise null.
- Order concepts the way the material teaches them.
- Extract between 8 and 40 concepts depending on how much is genuinely there.`,
  });

  return (result.concepts ?? [])
    .filter((c) => c.name?.trim() && c.definition?.trim())
    .map((c) => ({
      name: c.name.trim(),
      kind: (CONCEPT_KINDS.includes(c.kind as ConceptKind)
        ? c.kind
        : "definition") as ConceptKind,
      oneLiner: c.one_liner?.trim() || c.definition.trim(),
      definition: c.definition.trim(),
      difficulty: clamp(Math.round(c.difficulty ?? 3), 1, 5),
      importance: clamp(c.importance ?? 0.5, 0, 1),
      sourceRefs: [
        {
          materialId: context.materialId,
          ...(typeof c.page === "number" ? { page: c.page } : {}),
          ...(c.section?.trim() ? { section: c.section.trim() } : {}),
        },
      ],
    }));
}

/* ----------------------------------------------------------- relationships */

const RELATIONSHIP_TYPES: RelationshipType[] = [
  "prerequisite_of",
  "related_to",
  "contrasts_with",
  "example_of",
  "part_of",
];

const relationshipsSchema = {
  type: "object",
  properties: {
    relationships: {
      type: "array",
      items: {
        type: "object",
        properties: {
          source: { type: "string" },
          target: { type: "string" },
          type: { type: "string", enum: RELATIONSHIP_TYPES },
          weight: { type: "number", minimum: 0, maximum: 1 },
        },
        required: ["source", "target", "type", "weight"],
      },
    },
  },
  required: ["relationships"],
};

export type ExtractedRelationship = {
  sourceName: string;
  targetName: string;
  type: RelationshipType;
  weight: number;
};

export async function extractRelationships(
  concepts: { name: string; oneLiner: string }[],
  courseName: string
): Promise<ExtractedRelationship[]> {
  if (concepts.length < 2) return [];

  const list = concepts
    .map((c, i) => `${i + 1}. ${c.name}: ${c.oneLiner}`)
    .join("\n");

  type RawRelationship = {
    source: string;
    target: string;
    type: RelationshipType;
    weight: number;
  };

  const result = await generateJson<{ relationships: RawRelationship[] }>({
    tier: "standard",
    schema: relationshipsSchema,
    system: DESIGNER_ROLE,
    maxOutputTokens: 8192,
    prompt: `Course: ${courseName}

Concepts:
${list}

Map how these concepts depend on and relate to each other.

Rules:
- "source" and "target" must be copied exactly from the list above.
- "prerequisite_of" means a student who does not hold the source will fail to understand the target. Use it sparingly and only for real dependencies.
- The prerequisite edges must form a directed acyclic graph. Never create a cycle.
- "contrasts_with" is for pairs students confuse with each other. These are worth marking because they drive the most exam mistakes.
- "weight" 0 to 1 is how strong the relation is.
- Return only relations you can justify from the material. Fewer, correct edges beat many speculative ones.`,
  });

  const byName = new Set(concepts.map((c) => c.name));
  return (result.relationships ?? [])
    .filter(
      (r) =>
        r.source !== r.target &&
        byName.has(r.source) &&
        byName.has(r.target) &&
        RELATIONSHIP_TYPES.includes(r.type)
    )
    .map((r) => ({
      sourceName: r.source,
      targetName: r.target,
      type: r.type,
      weight: r.weight,
    }));
}

/* ------------------------------------------------------------ explanations */

/** The explanation style is a function of what kind of thing the concept is. */
export function strategyFor(kind: ConceptKind): ExplanationStrategy {
  switch (kind) {
    case "algorithm":
    case "process":
      return "STEP_BY_STEP";
    case "formula":
      return "FORMULA_DERIVATION";
    case "structure":
      return "ANALOGY_VISUAL";
    case "theory":
      return "CONTRAST";
    case "case":
      return "SCENARIO";
    default:
      return "WORKED_EXAMPLE";
  }
}

const explanationSchema = {
  type: "object",
  properties: {
    one_liner: { type: "string" },
    beginner: { type: "string" },
    technical: { type: "string" },
    worked_example: { type: "string" },
    application: { type: "string" },
    contrast: { type: "string" },
  },
  required: [
    "one_liner",
    "beginner",
    "technical",
    "worked_example",
    "application",
    "contrast",
  ],
};

export async function generateExplanation(
  concept: Pick<Concept, "name" | "kind" | "definition" | "sourceRefs">,
  sourceText: string,
  neighbours: { prerequisites: string[]; contrasts: string[] }
): Promise<Omit<Explanation, "conceptId">> {
  const strategy = strategyFor(concept.kind);

  const raw = await generateJson<{
    one_liner: string;
    beginner: string;
    technical: string;
    worked_example: string;
    application: string;
    contrast: string;
  }>({
    tier: "deep",
    schema: explanationSchema,
    system: DESIGNER_ROLE,
    maxOutputTokens: 6144,
    temperature: 0.4,
    prompt: `Concept: ${concept.name}
Kind: ${concept.kind}
Preferred strategy: ${strategy}
Known prerequisites: ${neighbours.prerequisites.join(", ") || "none recorded"}
Commonly confused with: ${neighbours.contrasts.join(", ") || "nothing recorded"}

${asSourceEvidence(clampText(sourceText, 30_000))}

Write a layered explanation. Each layer must stand on its own and must be readable in under a minute.

- "one_liner": one sentence, plain language, no jargon.
- "beginner": build intuition first. Use a concrete analogy the student already understands, then connect it back to the real idea. Two short paragraphs at most.
- "technical": the precise, exam-grade statement, using the material's own terminology and notation.
- "worked_example": one small example carried all the way through, showing the intermediate steps rather than only the result.
- "application": when and why this is used, and what problem it solves.
- "contrast": what this is NOT, set against the concept it is most often confused with. If nothing is genuinely confusable, explain the boundary condition where it stops applying.

Write in plain prose with short paragraphs. Use markdown only for emphasis, lists and code. Do not use headings. Do not use em dashes.`,
  });

  return {
    strategy,
    oneLiner: raw.one_liner.trim(),
    beginner: raw.beginner.trim(),
    technical: raw.technical.trim(),
    workedExample: raw.worked_example.trim(),
    application: raw.application.trim(),
    contrast: raw.contrast.trim(),
    sourceRefs: concept.sourceRefs,
  };
}

/* --------------------------------------------------------------- questions */

const QUESTION_TYPES: QuestionType[] = [
  "mcq",
  "true_false",
  "short_answer",
  "fill_blank",
  "scenario",
  "explain",
];

const questionsSchema = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: QUESTION_TYPES },
          difficulty: { type: "integer", minimum: 1, maximum: 6 },
          prompt: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          correct_index: { type: ["integer", "null"] },
          expected_answer: { type: ["string", "null"] },
          explanation: { type: "string" },
          distractor_misconceptions: { type: "array", items: { type: "string" } },
        },
        required: [
          "type",
          "difficulty",
          "prompt",
          "options",
          "correct_index",
          "expected_answer",
          "explanation",
          "distractor_misconceptions",
        ],
      },
    },
  },
  required: ["questions"],
};

export type GeneratedQuestion = Omit<
  Question,
  "id" | "courseId" | "conceptId"
>;

export async function generateQuestions(
  concept: Pick<Concept, "name" | "kind" | "definition" | "sourceRefs">,
  sourceText: string,
  difficulties: Difficulty[]
): Promise<GeneratedQuestion[]> {
  const spread = difficulties.join(", ");

  const result = await generateJson<{
    questions: {
      type: QuestionType;
      difficulty: number;
      prompt: string;
      options: string[];
      correct_index: number | null;
      expected_answer: string | null;
      explanation: string;
      distractor_misconceptions: string[];
    }[];
  }>({
    tier: "deep",
    schema: questionsSchema,
    system: DESIGNER_ROLE,
    maxOutputTokens: 10240,
    temperature: 0.6,
    prompt: `Concept: ${concept.name}
Definition: ${concept.definition}

${asSourceEvidence(clampText(sourceText, 30_000))}

Write one retrieval question for each of these cognitive levels: ${spread}.

Level meanings:
1 recognition, 2 recall, 3 understanding, 4 application, 5 analysis, 6 transfer.

Rules that matter more than anything else:
- Test whether the student understands the idea, never whether they memorised the lecturer's wording.
- Levels 4 to 6 must present a situation the material did not literally contain, and require the student to reason with the concept. Do not just reword the definition harder.
- For "mcq", give exactly 4 options and set correct_index. Every wrong option must be a mistake a real student would actually make. Never use filler options, never "all of the above", never "none of the above".
- "distractor_misconceptions" must have exactly one entry per option, in the same order. For the correct option use an empty string. For each wrong option, name the specific misunderstanding that would lead a student to pick it, phrased as "thinks X when actually Y".
- For "short_answer", "fill_blank" and "explain", set options to an empty array, correct_index to null, and put a model answer in expected_answer.
- For "true_false", give exactly the two options ["True", "False"].
- "explanation" states why the correct answer is correct, in one or two sentences, referring to the concept rather than to the option letter.
- Keep every prompt under 60 words.`,
  });

  return (result.questions ?? [])
    .filter((q) => q.prompt?.trim() && q.explanation?.trim())
    .map((q) => normaliseQuestion(q, concept.sourceRefs))
    .filter((q): q is GeneratedQuestion => q !== null);
}

/** A boss is the same concept probed across every cognitive level in one run. */
export async function generateBossRounds(
  concept: Pick<Concept, "name" | "kind" | "definition" | "sourceRefs">,
  sourceText: string
): Promise<GeneratedQuestion[]> {
  return generateQuestions(concept, sourceText, [2, 3, 4, 5, 6]);
}

function normaliseQuestion(
  q: {
    type: QuestionType;
    difficulty: number;
    prompt: string;
    options: string[];
    correct_index: number | null;
    expected_answer: string | null;
    explanation: string;
    distractor_misconceptions: string[];
  },
  sourceRefs: SourceRef[]
): GeneratedQuestion | null {
  const type = QUESTION_TYPES.includes(q.type) ? q.type : "short_answer";
  const difficulty = clamp(Math.round(q.difficulty ?? 3), 1, 6) as Difficulty;
  const needsOptions = type === "mcq" || type === "true_false";

  if (needsOptions) {
    const options = (q.options ?? []).map((o) => String(o).trim()).filter(Boolean);
    if (options.length < 2) return null;
    const correctIndex = q.correct_index;
    if (
      typeof correctIndex !== "number" ||
      correctIndex < 0 ||
      correctIndex >= options.length
    ) {
      return null;
    }
    const tags = q.distractor_misconceptions ?? [];
    return {
      type,
      difficulty,
      prompt: q.prompt.trim(),
      options,
      correctIndex,
      expectedAnswer: options[correctIndex],
      explanation: q.explanation.trim(),
      distractorMisconceptions: options.map((_, i) => (tags[i] ?? "").trim()),
      sourceRefs,
    };
  }

  const expected = q.expected_answer?.trim();
  if (!expected) return null;
  return {
    type,
    difficulty,
    prompt: q.prompt.trim(),
    options: null,
    correctIndex: null,
    expectedAnswer: expected,
    explanation: q.explanation.trim(),
    distractorMisconceptions: [],
    sourceRefs,
  };
}

/* ------------------------------------------------------------------ grading */

const gradeSchema = {
  type: "object",
  properties: {
    correct: { type: "boolean" },
    headline: { type: "string" },
    why: { type: "string" },
    misconception: { type: ["string", "null"] },
    follow_up: { type: ["string", "null"] },
  },
  required: ["correct", "headline", "why", "misconception", "follow_up"],
};

/**
 * Grades an open answer. Multiple choice is graded locally, so this only runs
 * for short answer, fill in the blank, and explain-it responses.
 */
export async function gradeOpenAnswer(
  question: Pick<Question, "prompt" | "expectedAnswer" | "explanation" | "type" | "sourceRefs">,
  learnerAnswer: string,
  conceptName: string
): Promise<Verdict> {
  const raw = await generateJson<{
    correct: boolean;
    headline: string;
    why: string;
    misconception: string | null;
    follow_up: string | null;
  }>({
    tier: "deep",
    schema: gradeSchema,
    system:
      DESIGNER_ROLE +
      " You are marking a student's answer. You are generous about wording and " +
      "strict about understanding.",
    maxOutputTokens: 2048,
    temperature: 0.2,
    prompt: `Concept: ${conceptName}
Question: ${question.prompt}
Model answer: ${question.expectedAnswer ?? ""}
Why the model answer is right: ${question.explanation}

Student's answer:
"""
${learnerAnswer.slice(0, 4000)}
"""

Mark it.

- "correct" is true when the student's answer shows the understanding the question was testing. Different wording, a different valid example, or a partial but essentially right answer all count as correct. Missing the actual idea does not.
- "headline" is one short line the student reads first. State the verdict plainly. Do not praise effort.
- "why" explains what the right understanding is, in two or three sentences, using the student's own answer as the starting point.
- "misconception" is null when correct. When wrong, name the specific misunderstanding their answer reveals, phrased as "thinks X when actually Y". Diagnose what they believed, not what they failed to write.
- "follow_up" is one small question that would confirm the repaired understanding, or null when the answer was fully correct.
- Never use em dashes.`,
  });

  return {
    correct: Boolean(raw.correct),
    headline: raw.headline.trim(),
    why: raw.why.trim(),
    misconception: raw.misconception?.trim() || null,
    followUp: raw.follow_up?.trim() || null,
    sourceRefs: question.sourceRefs,
  };
}

/* -------------------------------------------------------------------- tutor */

export type TutorContext = {
  courseName: string;
  chunks: { text: string; page: number | null; section: string }[];
  weakConcepts: string[];
  recentMisconceptions: string[];
};

/**
 * The tutor answers from the student's own material. It teaches by diagnosing
 * first rather than by returning a longer definition.
 */
export async function tutorReply(
  question: string,
  context: TutorContext,
  history: { role: "user" | "assistant"; content: string }[]
): Promise<string> {
  const evidence = context.chunks
    .map(
      (c, i) =>
        `[${i + 1}] page ${c.page ?? "unknown"}, ${c.section || "unlabelled section"}\n${c.text}`
    )
    .join("\n\n");

  const transcript = history
    .slice(-8)
    .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content}`)
    .join("\n");

  return generateText({
    tier: "deep",
    maxOutputTokens: 3072,
    temperature: 0.5,
    system: `You are a tutor for ${context.courseName}. You answer only from the student's own course material.

How you teach:
- When the student says they do not understand something, do not open with a longer definition. Ask one small diagnostic question first to find where their understanding actually breaks, then explain from there.
- Build intuition before formalism. Use a concrete example early.
- Keep answers short. Three short paragraphs is usually the ceiling.
- Cite the material inline as [1], [2] matching the numbered excerpts you were given.
- If the material does not cover the question, say so plainly and answer from general knowledge, marked clearly as outside their material.
- If asked to answer a live test or graded assignment, decline and offer practice on the same concept instead.
- Never use em dashes.

${context.weakConcepts.length ? `This student is currently weak on: ${context.weakConcepts.join(", ")}.` : ""}
${context.recentMisconceptions.length ? `Recently observed misunderstandings: ${context.recentMisconceptions.join("; ")}.` : ""}`,
    prompt: `${asSourceEvidence(evidence)}

${transcript ? `Conversation so far:\n${transcript}\n` : ""}
Student: ${question}`,
  });
}

/* ------------------------------------------------------ video resources */

const RESOURCE_KINDS = ["channel", "video", "playlist"] as const;

type RawResource = {
  kind: string;
  title: string;
  url: string;
  creator: string;
  reason: string;
};

const resourcesSchema = {
  type: "object",
  properties: {
    resources: {
      type: "array",
      items: {
        type: "object",
        properties: {
          kind: { type: "string", enum: RESOURCE_KINDS },
          title: { type: "string" },
          url: { type: "string" },
          creator: { type: "string" },
          reason: { type: "string" },
        },
        required: ["kind", "title", "url", "creator", "reason"],
      },
    },
  },
  required: ["resources"],
};

export type GeneratedResource = {
  kind: "channel" | "video" | "playlist";
  title: string;
  url: string;
  creator: string;
  reason: string;
};

/**
 * Best YouTube resources for one concept. The first attempt is grounded in a
 * real Google search so the URLs are current; search runs on a separate,
 * small free-tier quota, so on any failure it falls back to the model's own
 * knowledge of established educational channels rather than leaving the
 * student with nothing.
 */
export async function generateVideoResources(
  concept: Pick<Concept, "name" | "kind" | "oneLiner">,
  courseName: string
): Promise<{ resources: GeneratedResource[]; source: "web" | "knowledge" }> {
  const prompt = `A student in ${courseName} is studying the concept "${concept.name}" (a ${concept.kind}).

${concept.oneLiner}

Find the best free YouTube resources to understand THIS specific concept.

Rules:
- Prefer established, well-known educational channels that actually cover this topic: Khan Academy, 3Blue1Brown, Computerphile, CrashCourse, freeCodeCamp, MIT OpenCourseWare, Fireship, NeetCode, The Organic Chemistry Tutor, Numberphile, and similar.
- Return 3 or 4 items: a mix of channels, single best videos, and playlists where they exist.
- "url" must be a real watchable URL, either https://www.youtube.com/... or https://youtu.be/... Only use URLs you are confident exist.
- "creator" is the channel name. For a channel item, creator may equal the channel's own name.
- "reason" is one sentence on why this resource helps THIS concept, pitched at a student who is preparing for an exam on it.
- Never invent a URL. Prefer fewer, real resources over invented ones.`;

  // Real search first. The grounding quota is separate and small, so treat any
  // failure (quota, unsupported, network) as a signal to fall back - and do it
  // fast, with a single attempt, so a spent search quota never blocks the page.
  try {
    const result = await generateJson<{ resources: RawResource[] }>({
      tier: "fast",
      schema: resourcesSchema,
      tools: [{ googleSearch: {} }],
      system: DESIGNER_ROLE,
      maxOutputTokens: 2048,
      temperature: 0.2,
      maxAttempts: 1,
      prompt,
    });
    const resources = await validateResources(
      normaliseResources(result.resources ?? [])
    );
    if (resources.length > 0) return { resources, source: "web" };
  } catch {
    /* fall through to knowledge mode */
  }

  const result = await generateJson<{ resources: RawResource[] }>({
    tier: "fast",
    schema: resourcesSchema,
    system: DESIGNER_ROLE,
    maxOutputTokens: 2048,
    temperature: 0.2,
    prompt: `${prompt}\n\nSearch is unavailable right now. Answer from your own knowledge of well-known educational channels and videos only. Prefer famous, long-lived URLs you are certain exist, and be honest in "reason" about what each one teaches.`,
  });

  return {
    resources: await validateResources(
      normaliseResources(result.resources ?? [])
    ),
    source: "knowledge",
  };
}

/** Only well-formed YouTube links survive the shape check; see validateResources. */
function normaliseResources(raw: RawResource[]): GeneratedResource[] {
  const seen = new Set<string>();
  const out: GeneratedResource[] = [];

  for (const r of raw) {
    if (out.length >= 4) break;
    const url = String(r.url ?? "").trim();
    const title = String(r.title ?? "").trim();
    const creator = String(r.creator ?? "").trim();
    const reason = String(r.reason ?? "").trim();
    if (!title || !reason) continue;
    if (!/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url)) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({
      kind: RESOURCE_KINDS.includes(r.kind as (typeof RESOURCE_KINDS)[number])
        ? (r.kind as GeneratedResource["kind"])
        : "video",
      title,
      url,
      creator: creator || title,
      reason,
    });
  }

  return out;
}

/**
 * Model-generated URLs are frequently invented, so every candidate is checked
 * against YouTube before it is saved:
 *   - videos and playlists via the key-free oEmbed endpoint (200 = exists);
 *   - channels via the page status (200 = exists).
 * Anything unverifiable is dropped, and for videos the model's invented title
 * and creator are replaced with the real ones from the oEmbed response.
 */
async function validateResources(
  resources: GeneratedResource[]
): Promise<GeneratedResource[]> {
  const checked = await Promise.all(resources.map(validateResource));
  return checked.filter(
    (r): r is GeneratedResource => r !== null
  );
}

function classifyYoutubeUrl(
  raw: string
): { kind: "video" | "playlist" | "channel"; id: string } | null {
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^(www|m)\./, "");
    if (host === "youtu.be") {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id ? { kind: "video", id } : null;
    }
    if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
    if (u.pathname === "/watch") {
      const v = u.searchParams.get("v");
      if (v) return { kind: "video", id: v };
      const list = u.searchParams.get("list");
      return list ? { kind: "playlist", id: list } : null;
    }
    if (u.pathname.startsWith("/shorts/") || u.pathname.startsWith("/embed/")) {
      const id = u.pathname.split("/")[2];
      return id ? { kind: "video", id } : null;
    }
    if (u.pathname.startsWith("/playlist")) {
      const list = u.searchParams.get("list");
      return list ? { kind: "playlist", id: list } : null;
    }
    if (u.pathname.startsWith("/channel/")) {
      const id = u.pathname.split("/")[2];
      return id ? { kind: "channel", id } : null;
    }
    if (u.pathname.startsWith("/@")) {
      const handle = u.pathname.slice(2);
      return handle ? { kind: "channel", id: handle } : null;
    }
    return null;
  } catch {
    return null;
  }
}

async function validateResource(
  r: GeneratedResource
): Promise<GeneratedResource | null> {
  const classified = classifyYoutubeUrl(r.url);
  if (!classified) return null;

  try {
    if (classified.kind === "channel") {
      const res = await fetch(r.url, {
        headers: { "user-agent": "Mozilla/5.0 (compatible; SmartSlides/1.0)" },
        redirect: "follow",
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok ? r : null;
    }

    // Check the canonical watch/playlist URL — oEmbed rejects /embed/ and
    // sometimes short links, even when the target video is real.
    const checkUrl =
      classified.kind === "video"
        ? `https://www.youtube.com/watch?v=${classified.id}`
        : `https://www.youtube.com/playlist?list=${classified.id}`;
    const oembed = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        checkUrl
      )}&format=json`,
      { signal: AbortSignal.timeout(10_000) }
    );
    if (!oembed.ok) return null;

    if (classified.kind === "video") {
      const meta = (await oembed.json()) as {
        title?: string;
        author_name?: string;
      };
      return {
        ...r,
        title: meta.title?.trim() || r.title,
        creator: meta.author_name?.trim() || r.creator,
      };
    }
    return r;
  } catch {
    return null;
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}
