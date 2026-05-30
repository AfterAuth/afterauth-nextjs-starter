import { NextResponse } from "next/server";
import type { AfterAuthClient, JsonObject } from "@afterauth/sdk";

import { afterAuthClient } from "@/lib/afterauth";
import { demoUser } from "@/lib/demo-user";
import { trustCookies } from "@/lib/trust-state";

export async function POST() {
  let afterauth;

  try {
    afterauth = afterAuthClient();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "Add AFTERAUTH_API_KEY to .env.local before recording phone_verified.",
      },
      { status: 500 },
    );
  }

  try {
    const alreadyPersisted = await phoneEventPersisted(afterauth);

    if (!alreadyPersisted) {
      await afterauth.reportEvent({
        userId: demoUser.id,
        eventType: "phone_verified",
        requestId: `phone_verified_${crypto.randomUUID()}`,
        metadata: {
          source: "afterauth-nextjs-starter",
          milestoneId: "verify_phone",
          protectedActionKey: "research_annotation_api",
        } satisfies JsonObject,
      });
    }

    const persisted = alreadyPersisted || await phoneEventPersisted(afterauth);
    if (!persisted) {
      return NextResponse.json(
        {
          ok: false,
          error: "phone_verified was reported but could not be verified through AfterAuth events.",
        },
        { status: 502 },
      );
    }
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: "AfterAuth could not record phone_verified.",
        detail: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 502 },
    );
  }

  const response = NextResponse.json({
    ok: true,
    trust: { phoneVerified: true },
    evidence: {
      eventType: "phone_verified",
      source: "afterauth-nextjs-starter",
      milestoneId: "verify_phone",
    },
  });
  response.cookies.set(trustCookies.phone, "true", {
    sameSite: "lax",
    path: "/",
  });
  return response;
}

async function phoneEventPersisted(afterauth: AfterAuthClient): Promise<boolean> {
  const body = await afterauth.listEvents({
    userId: demoUser.id,
    eventType: "phone_verified",
    limit: 1,
  });
  return body.events.length > 0;
}
