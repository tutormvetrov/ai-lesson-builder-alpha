import type {
  ExerciseItem,
  LessonDraft,
  LessonRequest
} from "../../../shared/types/lesson.ts";
import {
  getBandTemplate,
  getLevelBand,
  getTopicVocabulary,
  renderContentTemplate
} from "./content-catalog.ts";

type LessonVariant = "default" | "refresh";

interface LessonBuildOptions {
  variant?: LessonVariant;
}

const alternateExerciseTitles: Record<string, string> = {
  basic: "Supported Speaking Swap",
  independent: "Opinion Exchange Task",
  advanced: "Perspective Shift Discussion"
};

const alternateExerciseTypes: Record<string, string> = {
  basic: "scaffolded-speaking",
  independent: "discussion-rebuild",
  advanced: "reformulation-clinic"
};

const alternateExerciseFrames: Record<string, string> = {
  basic:
    "Students rotate between short prompts about {{topic}}, reuse {{vocabularyPair}}, and answer with teacher support while they {{goalOrTopic}}. {{goalSentence}}",
  independent:
    "Students react to a partner's ideas about {{topic}}, extend the discussion with {{vocabularyPair}}, and keep the exchange moving through follow-up questions. {{goalSentence}}",
  advanced:
    "Students test contrasting viewpoints on {{topic}}, use precise language such as {{vocabularyPair}}, and reformulate weaker answers into more nuanced responses. {{goalSentence}}"
};

const alternateAudioFrames: Record<string, string> = {
  basic:
    "Welcome to this refreshed {{level}} lesson on {{topic}}. Students will notice key language such as {{vocabularyLine}}, practise it with support, and end with a short personalised task. {{goalAudio}}",
  independent:
    "Welcome to this refreshed {{level}} lesson on {{topic}}. Students will build stronger control of {{vocabularyLine}}, move through guided discussion, and finish with a more fluent speaking task. {{goalAudio}}",
  advanced:
    "Welcome to this refreshed {{level}} lesson on {{topic}}. Students will work with precise language such as {{vocabularyLine}}, refine their responses, and end with an extended discussion that rewards nuance. {{goalAudio}}"
};

function cleanSentence(value: string): string {
  return value.replace(/\s+/g, " ").replace(/[.?!]+$/g, "").trim();
}

function sentenceCase(value: string): string {
  if (!value) {
    return value;
  }

  return value[0].toUpperCase() + value.slice(1);
}

function normalizeGoal(goal?: string): string | undefined {
  if (!goal) {
    return undefined;
  }

  let cleaned = cleanSentence(goal);

  if (!cleaned) {
    return undefined;
  }

  cleaned = cleaned
    .replace(/^teach\s+(users|students|learners)\s+(to\s+)?/i, "")
    .replace(/^help\s+(users|students|learners)\s+(to\s+)?/i, "")
    .replace(/^make\s+(users|students|learners)\s+/i, "")
    .replace(/^students\s+(should\s+)?/i, "")
    .trim();

  return cleaned || undefined;
}

function buildGoalFocus(goal?: string): string | undefined {
  const normalizedGoal = normalizeGoal(goal);

  if (!normalizedGoal) {
    return undefined;
  }

  return sentenceCase(normalizedGoal);
}

function buildTitle(
  topic: string,
  level: LessonRequest["level"],
  goalFocus?: string
): string {
  if (!goalFocus) {
    return `${topic} Lesson (${level})`;
  }

  return `${topic}: ${goalFocus} (${level})`;
}

function trimTrailingPeriod(value: string): string {
  return value.replace(/\.$/, "");
}

function buildTemplateValues(input: LessonRequest, goalFocus?: string) {
  const vocabulary = getTopicVocabulary(input.topic);
  const vocabularyLine = vocabulary.slice(0, 3).join(", ");
  const vocabularyPair = vocabulary.slice(0, 2).join(" and ");
  const goalOrTopic = goalFocus
    ? goalFocus.toLowerCase()
    : `talk confidently about ${input.topic}`;
  const goalSentence = goalFocus
    ? `The main communicative focus is ${goalFocus.toLowerCase()}.`
    : "The main communicative focus is building confidence with the topic language.";
  const goalAudio = goalFocus
    ? `The main lesson focus is ${goalFocus.toLowerCase()}.`
    : "The main lesson focus is fluent classroom use of the target language.";

  return {
    topic: input.topic,
    level: input.level,
    vocabularyLine,
    vocabularyPair,
    goalOrTopic,
    goalSentence,
    goalAudio
  };
}

function buildOutline(
  input: LessonRequest,
  templateValues: Record<string, string>,
  variant: LessonVariant
): string[] {
  const levelBand = getLevelBand(input.level);
  const bandTemplate = getBandTemplate(levelBand);
  const frames =
    variant === "default"
      ? bandTemplate.outlineFrames
      : [...bandTemplate.outlineFrames.slice(1), bandTemplate.outlineFrames[0]];

  return frames.map((frame) =>
    trimTrailingPeriod(renderContentTemplate(frame, templateValues))
  );
}

export function buildExerciseDraft(
  input: LessonRequest,
  options: LessonBuildOptions = {}
): ExerciseItem {
  const variant = options.variant || "default";
  const goalFocus = buildGoalFocus(input.goal);
  const levelBand = getLevelBand(input.level);
  const bandTemplate = getBandTemplate(levelBand);
  const templateValues = buildTemplateValues(input, goalFocus);

  const type =
    variant === "default"
      ? bandTemplate.exerciseType
      : alternateExerciseTypes[levelBand];
  const title =
    variant === "default"
      ? bandTemplate.exerciseTitle
      : alternateExerciseTitles[levelBand];
  const frame =
    variant === "default"
      ? bandTemplate.exerciseFrame
      : alternateExerciseFrames[levelBand];

  return {
    type,
    title,
    content: trimTrailingPeriod(renderContentTemplate(frame, templateValues))
  };
}

export function buildLessonDraft(
  input: LessonRequest,
  options: LessonBuildOptions = {}
): LessonDraft {
  const variant = options.variant || "default";
  const goalFocus = buildGoalFocus(input.goal);
  const levelBand = getLevelBand(input.level);
  const bandTemplate = getBandTemplate(levelBand);
  const templateValues = buildTemplateValues(input, goalFocus);

  return {
    title: buildTitle(input.topic, input.level, goalFocus),
    outline: buildOutline(input, templateValues, variant),
    exercises: [buildExerciseDraft(input, options)],
    audioScript: trimTrailingPeriod(
      renderContentTemplate(
        variant === "default"
          ? bandTemplate.audioFrame
          : alternateAudioFrames[levelBand],
        templateValues
      )
    )
  };
}
