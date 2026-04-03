import { readFile } from "node:fs/promises";
import type {
  CEFRLevel,
  LessonDraft
} from "../../../shared/types/lesson.ts";
import {
  getBandTemplate,
  getLevelBand,
  getLevelGuidance,
  getTopicVocabulary
} from "./content-catalog.ts";

const lessonPromptUrl = new URL(
  "../../../content/prompts/lesson-generation.txt",
  import.meta.url
);
const exercisePromptUrl = new URL(
  "../../../content/prompts/exercise-regeneration.txt",
  import.meta.url
);
const teacherStyleGuideUrl = new URL(
  "../../../content/prompts/teacher-style-guide.txt",
  import.meta.url
);

let cachedLessonTemplate: string | undefined;
let cachedExerciseTemplate: string | undefined;
let cachedTeacherStyleGuide: string | undefined;

async function getLessonPromptTemplate(): Promise<string> {
  if (!cachedLessonTemplate) {
    cachedLessonTemplate = await readFile(lessonPromptUrl, "utf8");
  }

  return cachedLessonTemplate;
}

async function getExercisePromptTemplate(): Promise<string> {
  if (!cachedExerciseTemplate) {
    cachedExerciseTemplate = await readFile(exercisePromptUrl, "utf8");
  }

  return cachedExerciseTemplate;
}

async function getTeacherStyleGuide(): Promise<string> {
  if (!cachedTeacherStyleGuide) {
    cachedTeacherStyleGuide = await readFile(teacherStyleGuideUrl, "utf8");
  }

  return cachedTeacherStyleGuide;
}

function withFallbackGoal(goal?: string): string {
  return goal?.trim() || "No specific teacher goal provided.";
}

function buildTemplateGuidance(level: CEFRLevel): string {
  const levelBand = getLevelBand(level);
  const template = getBandTemplate(levelBand);

  return template.outlineFrames
    .map((frame, index) => `${index + 1}. ${frame}`)
    .join("\n");
}

function buildVocabularyGuidance(topic: string): string {
  return getTopicVocabulary(topic).join(", ");
}

function serializeLessonContext(lesson: LessonDraft): string {
  const exercise = lesson.exercises[0];

  return [
    `Title: ${lesson.title}`,
    `Outline: ${lesson.outline.join(" | ")}`,
    exercise
      ? `Current exercise: ${exercise.title} (${exercise.type}) - ${exercise.content}`
      : "Current exercise: none",
    `Audio script: ${lesson.audioScript}`
  ].join("\n");
}

export async function buildLessonPrompt(input: {
  topic: string;
  level: CEFRLevel;
  goal?: string;
  regenerate?: boolean;
}): Promise<string> {
  const [template, teacherStyleGuide] = await Promise.all([
    getLessonPromptTemplate(),
    getTeacherStyleGuide()
  ]);

  const refreshInstruction = input.regenerate
    ? "\nCreate a fresh alternative draft, not a cosmetic rewrite of the previous output."
    : "";

  return template
    .replaceAll("{{topic}}", input.topic)
    .replaceAll("{{level}}", input.level)
    .replaceAll("{{goal}}", withFallbackGoal(input.goal))
    .replaceAll("{{teacher_style_guide}}", teacherStyleGuide)
    .replaceAll("{{template_guidance}}", buildTemplateGuidance(input.level))
    .replaceAll("{{vocabulary_guidance}}", buildVocabularyGuidance(input.topic))
    .replaceAll("{{level_guidance}}", getLevelGuidance(input.level))
    .concat(refreshInstruction);
}

export async function buildExerciseRegenerationPrompt(input: {
  topic: string;
  level: CEFRLevel;
  goal?: string;
  lesson: LessonDraft;
}): Promise<string> {
  const [template, teacherStyleGuide] = await Promise.all([
    getExercisePromptTemplate(),
    getTeacherStyleGuide()
  ]);

  return template
    .replaceAll("{{topic}}", input.topic)
    .replaceAll("{{level}}", input.level)
    .replaceAll("{{goal}}", withFallbackGoal(input.goal))
    .replaceAll("{{teacher_style_guide}}", teacherStyleGuide)
    .replaceAll("{{lesson_context}}", serializeLessonContext(input.lesson))
    .replaceAll("{{level_guidance}}", getLevelGuidance(input.level))
    .replaceAll("{{vocabulary_guidance}}", buildVocabularyGuidance(input.topic));
}
