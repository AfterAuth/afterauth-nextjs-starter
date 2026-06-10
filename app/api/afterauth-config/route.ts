import { NextResponse } from "next/server";

import type { ConfigLoadResult } from "@/lib/activation-config";
import { afterAuthClient } from "@/lib/afterauth";
import { afterAuthStatus, configErrorDetail, configErrorMessage } from "@/lib/config-error";
import { getAfterAuthRuntimeEnvStatus } from "@/lib/runtime-env";

const DEFAULT_ACTION = "research_annotation_api";
const DEFAULT_ENVIRONMENT = "test";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action") ?? DEFAULT_ACTION;
  const environment = url.searchParams.get("environment") === "live" ? "live" : DEFAULT_ENVIRONMENT;
  const runtimeEnv = getAfterAuthRuntimeEnvStatus();
  let afterauth;

  if (!runtimeEnv.present) {
    return NextResponse.json({
      ok: false,
      status: "setup_required",
      environment,
      activationConfig: null,
      message: runtimeEnv.message,
    } satisfies ConfigLoadResult);
  }

  try {
    afterauth = afterAuthClient();
  } catch {
    return NextResponse.json({
      ok: false,
      status: "setup_required",
      environment,
      activationConfig: null,
      message: runtimeEnv.message,
    } satisfies ConfigLoadResult);
  }

  try {
    const body = await afterauth.getActivationConfig({
      action,
      environment,
    }, {
      next: { revalidate: 60 },
    });

    if (!body.activationConfig) {
      return NextResponse.json({
        ok: false,
        status: "configuration_error",
        environment,
        activationConfig: null,
        message: "AfterAuth returned an incomplete activation config payload.",
      } satisfies ConfigLoadResult);
    }

    return NextResponse.json({
      ok: true,
      status: "ready",
      environment: body.environment ?? environment,
      activationConfig: body.activationConfig,
    } satisfies ConfigLoadResult);
  } catch (error) {
    const status = afterAuthStatus(error);
    return NextResponse.json({
      ok: false,
      status: status === 404 ? "missing" : "configuration_error",
      environment,
      activationConfig: null,
      message: status ? configErrorMessage(status) : configErrorDetail(error),
    } satisfies ConfigLoadResult);
  }
}
