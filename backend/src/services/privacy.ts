import { fileURLToPath } from "node:url";
import type { PrivacyPolicyResponse } from "../../../shared/types/lesson.ts";

const lessonsStoredIn = fileURLToPath(
  new URL("../../data/lesson-history.sqlite", import.meta.url)
);
const audioStoredIn = fileURLToPath(
  new URL("../../generated-audio/", import.meta.url)
);

export function getPrivacyPolicy(retentionDays: number): PrivacyPolicyResponse {
  return {
    localOnly: true,
    retentionDays,
    lessonsStoredIn,
    audioStoredIn,
    summary:
      "Teacher accounts, lesson drafts, and generated audio stay on this machine. Saved lessons and audio older than the retention window are removed automatically."
  };
}
