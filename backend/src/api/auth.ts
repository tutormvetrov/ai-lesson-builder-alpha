import type {
  LoginRequest,
  RegisterTeacherRequest
} from "../../../shared/types/lesson.ts";

type LoginValidationResult =
  | { ok: true; value: LoginRequest }
  | { ok: false; error: string };

type RegisterValidationResult =
  | { ok: true; value: RegisterTeacherRequest }
  | { ok: false; error: string };

function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function normalizePassword(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function validateLoginRequest(payload: unknown): LoginValidationResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const input = payload as Record<string, unknown>;
  const email = normalizeEmail(input.email);
  const password = normalizePassword(input.password);

  if (!email) {
    return { ok: false, error: "Email is required." };
  }

  if (!password) {
    return { ok: false, error: "Password is required." };
  }

  return {
    ok: true,
    value: {
      email,
      password
    }
  };
}

export function validateRegisterTeacherRequest(
  payload: unknown
): RegisterValidationResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const input = payload as Record<string, unknown>;
  const email = normalizeEmail(input.email);
  const password = normalizePassword(input.password);
  const displayName =
    typeof input.displayName === "string" ? input.displayName.trim() : "";

  if (!email) {
    return { ok: false, error: "Email is required." };
  }

  if (!password) {
    return { ok: false, error: "Password is required." };
  }

  return {
    ok: true,
    value: {
      email,
      password,
      displayName: displayName || undefined
    }
  };
}
