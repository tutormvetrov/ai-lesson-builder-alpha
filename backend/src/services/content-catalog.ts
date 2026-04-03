import { readFileSync } from "node:fs";
import type { CEFRLevel } from "../../../shared/types/lesson.ts";

export type LevelBand = "basic" | "independent" | "advanced";

interface BandTemplate {
  outlineFrames: string[];
  exerciseType: string;
  exerciseTitle: string;
  exerciseFrame: string;
  audioFrame: string;
}

type BandTemplateMap = Record<LevelBand, BandTemplate>;
type VocabularyMap = Record<string, string[]>;
type LevelGuidanceMap = Record<CEFRLevel, string>;

const bandTemplates = JSON.parse(
  readFileSync(
    new URL("../../../content/lesson-templates/cefr-bands.json", import.meta.url),
    "utf8"
  )
) as BandTemplateMap;

const topicVocabulary = JSON.parse(
  readFileSync(
    new URL("../../../content/vocabulary/topic-seeds.json", import.meta.url),
    "utf8"
  )
) as VocabularyMap;

const levelGuidance = JSON.parse(
  readFileSync(
    new URL(
      "../../../content/lesson-templates/cefr-level-guidance.json",
      import.meta.url
    ),
    "utf8"
  )
) as LevelGuidanceMap;

function normalizeTopic(value: string): string {
  return value.toLowerCase().trim();
}

export function getLevelBand(level: CEFRLevel): LevelBand {
  if (level === "A1" || level === "A2") {
    return "basic";
  }

  if (level === "B1" || level === "B2") {
    return "independent";
  }

  return "advanced";
}

export function getBandTemplate(levelBand: LevelBand): BandTemplate {
  return bandTemplates[levelBand];
}

export function getTopicVocabulary(topic: string): string[] {
  const normalizedTopic = normalizeTopic(topic);
  const exactMatch = topicVocabulary[normalizedTopic];

  if (exactMatch) {
    return exactMatch;
  }

  const partialKey = Object.keys(topicVocabulary).find((key) => {
    if (key === "_default") {
      return false;
    }

    return normalizedTopic.includes(key) || key.includes(normalizedTopic);
  });

  if (partialKey) {
    return topicVocabulary[partialKey];
  }

  return topicVocabulary._default || [];
}

export function getLevelGuidance(level: CEFRLevel): string {
  return levelGuidance[level];
}

export function renderContentTemplate(
  template: string,
  values: Record<string, string>
): string {
  return Object.entries(values).reduce((result, [key, value]) => {
    return result.replaceAll(`{{${key}}}`, value);
  }, template);
}
