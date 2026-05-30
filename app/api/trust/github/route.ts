import { NextResponse } from "next/server";

import { trustCookies } from "@/lib/trust-state";

export async function POST() {
  const response = NextResponse.json({
    ok: true,
    trust: { githubConnected: true },
    note: "The starter now passes github_connected=true. Create the one-time grant in AfterAuth when you want to model the boost.",
  });
  response.cookies.set(trustCookies.github, "true", {
    sameSite: "lax",
    path: "/",
  });
  return response;
}
