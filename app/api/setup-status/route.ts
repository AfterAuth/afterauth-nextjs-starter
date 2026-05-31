import { NextResponse } from "next/server";

import type { ConfigLoadResult } from "@/lib/activation-config";
import { afterAuthClient } from "@/lib/afterauth";
import { afterAuthStatus, configErrorDetail, configErrorMessage } from "@/lib/config-error";
import { readSetupProof } from "@/lib/proof-store";
import { buildSetupStatus } from "@/lib/setup-status";

const DEFAULT_ACTION = "research_annotation_api";
const DEFAULT_ENVIRONMENT = "test";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action") ?? DEFAULT_ACTION;
  const environment = url.searchParams.get("environment") === "live" ? "live" : DEFAULT_ENVIRONMENT;
  const envPresent = Boolean(process.env.AFTERAUTH_API_KEY);
  const configResult = await loadConfigResult({ action, environment, envPresent });
  const storedProof = proofForSelectedAction(await readSetupProof(), { action, environment });
  const setupStatus = buildSetupStatus({
    envPresent,
    configResult,
    storedProof,
  });

  return withCors(request, NextResponse.json({
    ok: true,
    apiReachable: envPresent && configResult.status !== "configuration_error",
    environment,
    nextAction: setupStatus.nextAction.label,
    setupStatus,
  }));
}

export async function OPTIONS(request: Request) {
  return withCors(request, new NextResponse(null, { status: 204 }));
}

function withCors(request: Request, response: NextResponse) {
  const origin = request.headers.get("origin");
  if (origin && allowedDashboardOrigins().has(normalizeOrigin(origin))) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
    response.headers.set("Access-Control-Allow-Headers", "Content-Type");
    response.headers.set("Vary", "Origin");
  }
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function allowedDashboardOrigins() {
  return new Set([
    "http://localhost:3003",
    "https://dashboard.afterauth.com",
    process.env.NEXT_PUBLIC_AFTERAUTH_DASHBOARD_URL,
  ].filter((origin): origin is string => Boolean(origin)).map(normalizeOrigin));
}

function normalizeOrigin(origin: string) {
  return origin.replace(/\/$/, "").toLowerCase();
}

function proofForSelectedAction(
  proof: Awaited<ReturnType<typeof readSetupProof>>,
  input: { action: string; environment: "test" | "live" },
) {
  if (!proof) return null;
  if (proof.action !== input.action) return null;
  if (proof.environment && proof.environment !== input.environment) return null;
  return proof;
}

async function loadConfigResult(input: {
  action: string;
  environment: "test" | "live";
  envPresent: boolean;
}): Promise<ConfigLoadResult> {
  if (!input.envPresent) {
    return {
      ok: false,
      status: "setup_required",
      environment: input.environment,
      activationConfig: null,
      message: "Add AFTERAUTH_API_KEY to .env.local to load managed access config.",
    };
  }

  try {
    const body = await afterAuthClient().getActivationConfig({
      action: input.action,
      environment: input.environment,
    }, {
      next: { revalidate: 60 },
    });

    if (!body.activationConfig) {
      return {
        ok: false,
        status: "configuration_error",
        environment: input.environment,
        activationConfig: null,
        message: "AfterAuth returned an incomplete activation config payload.",
      };
    }

    return {
      ok: true,
      status: "ready",
      environment: body.environment ?? input.environment,
      activationConfig: body.activationConfig,
    };
  } catch (error) {
    const status = afterAuthStatus(error);
    return {
      ok: false,
      status: status === 404 ? "missing" : "configuration_error",
      environment: input.environment,
      activationConfig: null,
      message: status ? configErrorMessage(status) : configErrorDetail(error),
    };
  }
}
