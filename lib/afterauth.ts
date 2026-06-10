import "server-only";

import { AfterAuthClient } from "@afterauth/sdk";
import { hasAfterAuthRuntimeEnv } from "@/lib/runtime-env";

export function afterAuthClient(): AfterAuthClient {
  const apiKey = process.env.AFTERAUTH_API_KEY;
  if (!apiKey || !hasAfterAuthRuntimeEnv({ apiKey })) {
    throw new Error("AFTERAUTH_API_KEY is not configured");
  }

  return new AfterAuthClient({
    apiKey,
    baseUrl: process.env.AFTERAUTH_API_URL,
  });
}
