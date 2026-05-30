import "server-only";

import { AfterAuthClient } from "@afterauth/sdk";

export function afterAuthClient(): AfterAuthClient {
  const apiKey = process.env.AFTERAUTH_API_KEY;
  if (!apiKey) {
    throw new Error("AFTERAUTH_API_KEY is not configured");
  }

  return new AfterAuthClient({
    apiKey,
    baseUrl: process.env.AFTERAUTH_API_URL,
  });
}
