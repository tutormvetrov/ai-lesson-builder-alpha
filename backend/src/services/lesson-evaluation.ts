import type {
  LessonDraft,
  LessonEvaluation,
  LessonRequest
} from "../../../shared/types/lesson.ts";
import { getTopicVocabulary } from "./content-catalog.ts";

function scoreFromHits(hits: number, maxHits: number): number {
  const ratio = maxHits === 0 ? 0 : hits / maxHits;

  if (ratio >= 0.9) {
    return 5;
  }

  if (ratio >= 0.65) {
    return 4;
  }

  if (ratio >= 0.4) {
    return 3;
  }

  if (ratio >= 0.2) {
    return 2;
  }

  return 1;
}

function normalize(value: string): string {
  return value.toLowerCase();
}

function countContains(text: string, values: string[]): number {
  const haystack = normalize(text);

  return values.reduce((total, value) => {
    return total + (haystack.includes(normalize(value)) ? 1 : 0);
  }, 0);
}

export function evaluateLessonDraft(
  request: LessonRequest,
  lesson: LessonDraft
): LessonEvaluation {
  const vocabulary = getTopicVocabulary(request.topic).slice(0, 4);
  const lessonText = [
    lesson.title,
    ...lesson.outline,
    ...lesson.exercises.map((exercise) => `${exercise.title} ${exercise.content}`),
    lesson.audioScript
  ].join(" ");
  const topicTerms = [request.topic, ...vocabulary];
  const actionTerms = ["students", "pair", "task", "practice", "discuss", "use"];
  const relevanceHits = countContains(lessonText, topicTerms);
  const usefulnessHits = countContains(
    lessonText,
    actionTerms.concat(request.goal ? [request.goal] : [])
  );
  const exerciseText =
    lesson.exercises[0]?.content || lesson.exercises.map((item) => item.content).join(" ");
  const exerciseHits = countContains(exerciseText, [
    request.topic,
    "students",
    "pairs",
    "questions",
    "language"
  ]);
  const audioHits = countContains(lesson.audioScript, [
    request.topic,
    "welcome",
    "lesson",
    "practice",
    "task"
  ]);

  const cefrFit =
    request.level.startsWith("A")
      ? lesson.audioScript.length < 320
        ? 5
        : 4
      : request.level.startsWith("B")
        ? lesson.outline.length >= 4
          ? 5
          : 4
        : lesson.exercises[0]?.content.length > 110
          ? 5
          : 4;

  const relevance = scoreFromHits(relevanceHits, topicTerms.length);
  const teacherUsefulness = scoreFromHits(usefulnessHits, actionTerms.length + 1);
  const exerciseQuality = scoreFromHits(exerciseHits, 5);
  const audioClarity = scoreFromHits(audioHits, 5);

  return {
    relevance,
    cefrFit,
    teacherUsefulness,
    exerciseQuality,
    audioClarity,
    summary: `Strongest areas: relevance ${relevance}/5 and teacher usefulness ${teacherUsefulness}/5. Review audio clarity if you want a more polished read-aloud script.`
  };
}
