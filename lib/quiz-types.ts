export interface QuizQuestion {
  id: number;
  question: string;
  options: string[];
  correct: number;
  explanation: string;
  difficulty: string;
  page_reference: string;
}

export function isValidQuizQuestions(value: unknown): value is QuizQuestion[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  for (const q of value) {
    if (!q || typeof q !== "object") return false;
    const o = q as Record<string, unknown>;
    if (typeof o.question !== "string" || !o.question.trim()) return false;
    if (!Array.isArray(o.options) || o.options.length < 2) return false;
    if (!o.options.every((x) => typeof x === "string")) return false;
    if (typeof o.correct !== "number" || o.correct < 0 || o.correct >= o.options.length)
      return false;
    if (typeof o.explanation !== "string") return false;
    if (typeof o.difficulty !== "string") return false;
    if (typeof o.page_reference !== "string") return false;
  }
  return true;
}
