import { cookies } from "next/headers";
import type { TrustSignals } from "@afterauth/sdk";

const GITHUB_COOKIE = "founderos_github_connected";
const PHONE_COOKIE = "founderos_phone_verified";

export type DemoTrustState = {
  githubConnected: boolean;
  phoneVerified: boolean;
};

export async function readTrustState(): Promise<DemoTrustState> {
  const store = await cookies();
  return {
    githubConnected: store.get(GITHUB_COOKIE)?.value === "true",
    phoneVerified: store.get(PHONE_COOKIE)?.value === "true",
  };
}

export function trustSignals(state: DemoTrustState): TrustSignals {
  return {
    github_connected: state.githubConnected,
  };
}

export const trustCookies = {
  github: GITHUB_COOKIE,
  phone: PHONE_COOKIE,
};
