import { getCourse } from "@/lib/repo/courses";
import { listConcepts, listRelationships } from "@/lib/repo/concepts";
import { listMaterials } from "@/lib/repo/materials";
import {
  countAttemptsToday,
  emptyMastery,
  getMasteryMap,
  listMisconceptions,
  studyDays,
} from "@/lib/repo/mastery";
import { listAchievements, totalXp, xpToday } from "@/lib/repo/game";
import { buildLevels, buildNodes, type ConceptNode, type CourseLevel } from "@/lib/engine/graph";
import { computeStreak, levelFromXp, studiedToday, todaysQuest, type Quest } from "@/lib/engine/game";
import { buildStudyPlan, nextBestAction, type StudyPlan } from "@/lib/engine/planner";
import { dueNodes } from "@/lib/engine/session";
import type { Course, Misconception } from "@/lib/types";

export type CourseState = {
  course: Course;
  nodes: ConceptNode[];
  levels: CourseLevel[];
  /** Mean mastery across every concept, 0 to 1. */
  mastery: number;
  conceptCount: number;
  masteredCount: number;
  dueCount: number;
  weakest: ConceptNode[];
  strongest: ConceptNode[];
  misconceptions: Misconception[];
  quest: Quest;
  nextAction: ReturnType<typeof nextBestAction>;
  plan: StudyPlan;
  streak: number;
  studiedToday: boolean;
  xp: number;
  xpToday: number;
  learnerLevel: ReturnType<typeof levelFromXp>;
  achievements: ReturnType<typeof listAchievements>;
  materials: ReturnType<typeof listMaterials>;
  processing: boolean;
  ready: boolean;
};

/**
 * Everything the course dashboard needs, assembled once on the server.
 *
 * The dashboard's job is to answer "what should I do next", so the derived
 * pieces (quest, next action, plan) are computed here rather than left for the
 * client to reconstruct from raw rows.
 */
export function getCourseState(courseId: string, now = new Date()): CourseState | null {
  const course = getCourse(courseId);
  if (!course) return null;

  const concepts = listConcepts(courseId);
  const relationships = listRelationships(courseId);
  const masteryMap = getMasteryMap(courseId);
  const nodes = buildNodes(concepts, relationships, masteryMap, emptyMastery);
  const levels = buildLevels(nodes);
  const materials = listMaterials(courseId);

  const mastery =
    nodes.length > 0
      ? nodes.reduce((sum, n) => sum + n.mastery.score, 0) / nodes.length
      : 0;

  const seen = nodes.filter((n) => n.mastery.attempts > 0);
  const weakest = [...seen]
    .sort((a, b) => a.mastery.score - b.mastery.score)
    .slice(0, 4);
  const strongest = [...seen]
    .sort((a, b) => b.mastery.score - a.mastery.score)
    .filter((n) => n.mastery.score >= 0.6)
    .slice(0, 3);

  const days = studyDays(courseId);
  const xp = totalXp(courseId);

  return {
    course,
    nodes,
    levels,
    mastery,
    conceptCount: nodes.length,
    masteredCount: nodes.filter((n) => n.mastery.score >= 0.81).length,
    dueCount: dueNodes(nodes, now).length,
    weakest,
    strongest,
    misconceptions: listMisconceptions(courseId, { openOnly: true }).slice(0, 5),
    quest: todaysQuest(nodes, countAttemptsToday(courseId), now),
    nextAction: nextBestAction(nodes, course.examDate, now),
    plan: buildStudyPlan(nodes, course.examDate, now),
    streak: computeStreak(days, now),
    studiedToday: studiedToday(days, now),
    xp,
    xpToday: xpToday(courseId),
    learnerLevel: levelFromXp(xp),
    achievements: listAchievements(courseId),
    materials,
    processing: materials.some(
      (m) => m.status !== "completed" && m.status !== "failed"
    ),
    ready: nodes.length > 0,
  };
}
