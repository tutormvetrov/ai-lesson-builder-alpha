import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function parseEnvFile(content: string): Record<string, string> {
  const variables: Record<string, string> = {};

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");

    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();

    if (!key) {
      continue;
    }

    variables[key] = value.replace(/^"|"$/g, "");
  }

  return variables;
}

export function loadEnvironmentFiles(
  cwd = process.cwd(),
  env: NodeJS.ProcessEnv = process.env
): NodeJS.ProcessEnv {
  const envPaths = [
    resolve(cwd, "backend", ".env"),
    resolve(cwd, "backend", ".env.local")
  ];

  for (const envPath of envPaths) {
    if (!existsSync(envPath)) {
      continue;
    }

    const variables = parseEnvFile(readFileSync(envPath, "utf8"));

    for (const [key, value] of Object.entries(variables)) {
      if (!(key in env)) {
        env[key] = value;
      }
    }
  }

  return env;
}
