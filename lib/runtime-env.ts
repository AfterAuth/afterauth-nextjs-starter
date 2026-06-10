import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export type AfterAuthRuntimeEnvStatus = {
  present: boolean;
  message: string;
};

export function hasAfterAuthRuntimeEnv(input: {
  apiKey?: string;
  nodeEnv?: string;
  envFilePath?: string;
  allowProcessEnvOnly?: boolean;
} = {}): boolean {
  return getAfterAuthRuntimeEnvStatus(input).present;
}

export function getAfterAuthRuntimeEnvStatus(input: {
  apiKey?: string;
  nodeEnv?: string;
  envFilePath?: string;
  allowProcessEnvOnly?: boolean;
} = {}): AfterAuthRuntimeEnvStatus {
  const apiKey = input.apiKey ?? process.env.AFTERAUTH_API_KEY;
  if (!apiKey) {
    return {
      present: false,
      message: missingEnvMessage(input.envFilePath),
    };
  }

  const nodeEnv = input.nodeEnv ?? process.env.NODE_ENV;
  const allowProcessEnvOnly = input.allowProcessEnvOnly ?? process.env.AFTERAUTH_ALLOW_PROCESS_ENV_ONLY === "true";
  if (nodeEnv !== "development" || allowProcessEnvOnly) {
    return {
      present: true,
      message: "Server env is present.",
    };
  }

  const envFilePath = input.envFilePath ?? path.join(process.cwd(), ".env.local");
  if (envFileContainsAfterAuthKey(envFilePath)) {
    return {
      present: true,
      message: "Server env is present.",
    };
  }

  return {
    present: false,
    message: missingEnvMessage(envFilePath),
  };
}

export function envFileContainsAfterAuthKey(filePath: string): boolean {
  if (!existsSync(filePath)) return false;

  const content = readFileSync(filePath, "utf8");
  return content
    .split(/\r?\n/)
    .some((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return false;
      const match = trimmed.match(/^AFTERAUTH_API_KEY\s*=\s*(.+)$/);
      if (!match) return false;
      return match[1].trim().length > 0;
    });
}

function missingEnvMessage(envFilePath = path.join(process.cwd(), ".env.local")): string {
  const envLocalTypoPath = path.join(path.dirname(envFilePath), "env.local");
  if (!existsSync(envFilePath) && envFileContainsAfterAuthKey(envLocalTypoPath)) {
    return "Rename env.local to .env.local. Next.js ignores env.local because it is missing the leading dot. Restart the starter after renaming.";
  }

  return "Add AFTERAUTH_API_KEY to .env.local to load managed access config.";
}
