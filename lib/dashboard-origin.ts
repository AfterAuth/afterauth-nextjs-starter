/**
 * Dashboard origin resolution for every dashboard-bound CTA in the starter.
 *
 * Default is the hosted dashboard. A local or alternate dashboard is used
 * only when NEXT_PUBLIC_AFTERAUTH_DASHBOARD_URL is explicitly set — strangers
 * cannot run the private dashboard locally, so the starter never guesses at
 * a localhost origin.
 */
export const HOSTED_DASHBOARD_ORIGIN = "https://dashboard.afterauth.com";

export type DashboardOriginResolution = {
  origin: string;
  /** True when the origin came from NEXT_PUBLIC_AFTERAUTH_DASHBOARD_URL. */
  explicit: boolean;
};

export function resolveDashboardOrigin(explicitOrigin?: string | null): DashboardOriginResolution {
  const raw = explicitOrigin?.trim();
  if (!raw) return { origin: HOSTED_DASHBOARD_ORIGIN, explicit: false };
  try {
    return { origin: new URL(raw).origin, explicit: true };
  } catch {
    return { origin: HOSTED_DASHBOARD_ORIGIN, explicit: false };
  }
}

export function buildDashboardSetupUrl(input: {
  dashboardOrigin: string;
  starterOrigin: string;
  returnTo: string;
}): string {
  const url = new URL("/activation/connect-starter", input.dashboardOrigin);
  url.searchParams.set("starterOrigin", input.starterOrigin);
  url.searchParams.set("returnTo", input.returnTo);
  return url.toString();
}

export function localDashboardGuidance(origin: string): string {
  return `Your configured dashboard at ${origin} isn't responding. Start it from the afterauth repo (apps/dashboard), or remove NEXT_PUBLIC_AFTERAUTH_DASHBOARD_URL from .env.local to use the hosted dashboard.`;
}
