"use client";

import { useState } from "react";
import {
  ClipboardList,
  CheckCircle,
  XCircle,
  RotateCcw,
  Trophy,
  ChevronRight,
} from "lucide-react";
import { FunLoader } from "./FunLoader";

interface Question {
  id: number;
  question: string;
  options: string[];
  correct: number;
  explanation: string;
  difficulty: string;
  page_reference: string;
}

type Difficulty = "mixed" | "easy" | "medium" | "hard";

export function QuizView({ slideText }: { slideText: string }) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [showResults, setShowResults] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("mixed");
  const [questionCount, setQuestionCount] = useState(10);

  const generateQuiz = async () => {
    setLoading(true);
    setError(null);
    setQuestions([]);
    setCurrentQ(0);
    setSelected(null);
    setAnswered(false);
    setScore(0);
    setAnsweredCount(0);
    setShowResults(false);

    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: slideText,
          difficulty,
          count: questionCount,
        }),
      });
      if (!res.ok) throw new Error("Quiz generation failed");
      const data = await res.json();
      if (!data.questions?.length) throw new Error("No questions generated");
      setQuestions(data.questions);
    } catch {
      setError("Failed to generate quiz. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (optionIndex: number) => {
    if (answered) return;
    setSelected(optionIndex);
    setAnswered(true);
    setAnsweredCount((c) => c + 1);
    if (optionIndex === questions[currentQ].correct) {
      setScore((s) => s + 1);
    }
  };

  const nextQuestion = () => {
    if (currentQ + 1 >= questions.length) {
      setShowResults(true);
    } else {
      setCurrentQ((c) => c + 1);
      setSelected(null);
      setAnswered(false);
    }
  };

  // Setup screen
  if (questions.length === 0 && !loading) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-2 mb-6">
          <ClipboardList className="w-5 h-5 text-blue-600" />
          <h2 className="text-xl font-semibold">Generate Quiz</h2>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-700 p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium mb-2">Difficulty</label>
            <div className="grid grid-cols-4 gap-2">
              {(["mixed", "easy", "medium", "hard"] as Difficulty[]).map((d) => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  className={`py-2 px-3 rounded-lg text-sm font-medium capitalize transition-colors ${
                    difficulty === d
                      ? "bg-blue-600 text-white"
                      : "bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Number of questions
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[5, 10, 15, 20].map((n) => (
                <button
                  key={n}
                  onClick={() => setQuestionCount(n)}
                  className={`py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                    questionCount === n
                      ? "bg-blue-600 text-white"
                      : "bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={generateQuiz}
            className="w-full py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
          >
            Generate Quiz
          </button>
        </div>

        {error && (
          <div className="mt-4 p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-lg text-red-600 dark:text-red-400">
            {error}
          </div>
        )}
      </div>
    );
  }

  if (loading) {
    return (
      <FunLoader subtitle={`Creating ${questionCount} questions at ${difficulty} difficulty`} />
    );
  }

  // Results screen
  if (showResults) {
    const percentage = Math.round((score / questions.length) * 100);
    return (
      <div className="max-w-2xl mx-auto text-center py-8">
        <Trophy
          className={`w-16 h-16 mx-auto mb-4 ${
            percentage >= 80
              ? "text-yellow-500"
              : percentage >= 60
                ? "text-blue-500"
                : "text-zinc-400"
          }`}
        />
        <h2 className="text-3xl font-bold mb-2">
          {score} / {questions.length}
        </h2>
        <p className="text-lg text-zinc-500 mb-1">{percentage}% correct</p>
        <p className="text-zinc-500 mb-8">
          {percentage >= 80
            ? "Excellent! You know this material well."
            : percentage >= 60
              ? "Good job! Review the topics you missed."
              : "Keep studying — focus on the explanations below."}
        </p>

        <button
          onClick={generateQuiz}
          className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors mb-8"
        >
          <RotateCcw className="w-4 h-4" />
          New Quiz
        </button>

        {/* Review missed questions */}
        <div className="text-left space-y-4">
          <h3 className="font-semibold text-lg">Review All Questions</h3>
          {questions.map((q, i) => (
            <div
              key={q.id}
              className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-700 p-4"
            >
              <p className="font-medium text-sm mb-2">
                {i + 1}. {q.question}
              </p>
              <div className="space-y-1 mb-3">
                {q.options.map((opt, oi) => (
                  <p
                    key={oi}
                    className={`text-sm pl-3 ${
                      oi === q.correct
                        ? "text-green-600 dark:text-green-400 font-medium"
                        : "text-zinc-500"
                    }`}
                  >
                    {opt}
                  </p>
                ))}
              </div>
              <p className="text-xs text-zinc-500 bg-zinc-50 dark:bg-zinc-800 rounded-lg p-2">
                {q.explanation} — {q.page_reference}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Quiz question
  const q = questions[currentQ];

  return (
    <div className="max-w-2xl mx-auto">
      {/* Progress */}
      <div className="flex items-center justify-between mb-2 text-sm text-zinc-500">
        <span>
          Question {currentQ + 1} of {questions.length}
        </span>
        <span>
          Score: {score}/{answeredCount}
        </span>
      </div>
      <div className="w-full h-2 bg-zinc-200 dark:bg-zinc-700 rounded-full mb-6">
        <div
          className="h-2 bg-blue-600 rounded-full transition-all"
          style={{
            width: `${((currentQ + (answered ? 1 : 0)) / questions.length) * 100}%`,
          }}
        />
      </div>

      {/* Question */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-700 p-6">
        <div className="flex items-center gap-2 mb-1">
          <span
            className={`text-xs font-medium px-2 py-0.5 rounded-full ${
              q.difficulty === "easy"
                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                : q.difficulty === "medium"
                  ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400"
                  : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
            }`}
          >
            {q.difficulty}
          </span>
          <span className="text-xs text-zinc-400">{q.page_reference}</span>
        </div>
        <h3 className="text-lg font-medium mt-3 mb-5">{q.question}</h3>

        <div className="space-y-2">
          {q.options.map((option, i) => {
            let classes =
              "w-full text-left p-4 rounded-lg border text-sm transition-all ";
            if (!answered) {
              classes +=
                selected === i
                  ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
                  : "border-zinc-200 dark:border-zinc-700 hover:border-blue-300 dark:hover:border-blue-600";
            } else if (i === q.correct) {
              classes +=
                "border-green-500 bg-green-50 dark:bg-green-950/30 text-green-700 dark:text-green-400";
            } else if (i === selected) {
              classes +=
                "border-red-500 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400";
            } else {
              classes += "border-zinc-200 dark:border-zinc-700 opacity-50";
            }

            return (
              <button
                key={i}
                onClick={() => handleSelect(i)}
                disabled={answered}
                className={classes}
              >
                <div className="flex items-center gap-3">
                  {answered && i === q.correct && (
                    <CheckCircle className="w-5 h-5 text-green-500 shrink-0" />
                  )}
                  {answered && i === selected && i !== q.correct && (
                    <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                  )}
                  <span>{option}</span>
                </div>
              </button>
            );
          })}
        </div>

        {answered && (
          <div className="mt-4 p-3 bg-zinc-50 dark:bg-zinc-800 rounded-lg">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {q.explanation}
            </p>
          </div>
        )}

        {answered && (
          <button
            onClick={nextQuestion}
            className="mt-4 w-full flex items-center justify-center gap-2 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
          >
            {currentQ + 1 >= questions.length ? "See Results" : "Next Question"}
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
