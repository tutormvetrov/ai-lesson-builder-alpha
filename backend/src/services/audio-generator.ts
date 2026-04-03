import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type {
  AudioRequest,
  AudioResponse,
  AudioVoice
} from "../../../shared/types/lesson.ts";

const execFileAsync = promisify(execFile);
const generatedAudioRootUrl = new URL("../../generated-audio/", import.meta.url);
const generatedAudioRootPath = fileURLToPath(generatedAudioRootUrl);
const generateScriptPath = fileURLToPath(
  new URL("../../../scripts/generate-audio.ps1", import.meta.url)
);
const listVoicesScriptPath = fileURLToPath(
  new URL("../../../scripts/list-audio-voices.ps1", import.meta.url)
);

export async function generateAudioClip(
  input: AudioRequest
): Promise<AudioResponse> {
  await mkdir(generatedAudioRootPath, { recursive: true });

  const startedAt = performance.now();
  const generatedAt = new Date().toISOString();
  const fileName = `lesson-${Date.now()}-${randomUUID().slice(0, 8)}.wav`;
  const outputPath = fileURLToPath(
    new URL(`../../generated-audio/${fileName}`, import.meta.url)
  );

  try {
    await execFileAsync(
      "powershell",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        generateScriptPath,
        "-OutputPath",
        outputPath,
        "-Text",
        input.text,
        "-Voice",
        input.voice || "",
        "-Rate",
        String(input.rate || 0)
      ],
      {
        windowsHide: true,
        maxBuffer: 1024 * 1024
      }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Audio generation failed.";
    throw new Error(`Windows speech synthesis failed. ${message}`);
  }

  const durationMs = Math.round(performance.now() - startedAt);

  return {
    provider: "windows-sapi",
    audioUrl: `/generated-audio/${fileName}`,
    mimeType: "audio/wav",
    fileName,
    generatedAt,
    voice: input.voice,
    durationMs,
    historyId: input.historyId,
    meta: {
      providerUsed: "windows-sapi",
      durationMs
    }
  };
}

export async function listAudioVoices(): Promise<AudioVoice[]> {
  try {
    const { stdout } = await execFileAsync(
      "powershell",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        listVoicesScriptPath
      ],
      {
        windowsHide: true,
        maxBuffer: 1024 * 1024
      }
    );
    const parsed = JSON.parse(stdout.trim()) as AudioVoice[];

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (voice) =>
        Boolean(voice) &&
        typeof voice.id === "string" &&
        typeof voice.name === "string"
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to list installed voices.";
    throw new Error(`Windows voice lookup failed. ${message}`);
  }
}
