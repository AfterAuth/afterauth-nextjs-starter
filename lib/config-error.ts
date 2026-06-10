/**
 * Shared helpers for interpreting AfterAuth config-load errors.
 * Used by both /api/afterauth-config and /api/setup-status route handlers.
 */

export function configErrorMessage(status: number): string {
  if (status === 403) return "Runtime key and requested environment do not match.";
  if (status === 404) return "FounderOS sample config is missing for this Application. Install or repair it from dashboard setup.";
  if (status === 429) return "Activation config reads are rate limited. Try again shortly.";
  return "AfterAuth could not load the activation config.";
}

export function afterAuthStatus(error: unknown): number | null {
  if (!(error instanceof Error)) return null;
  const match = error.message.match(/AfterAuth API Error \((\d+)\)/);
  return match ? Number(match[1]) : null;
}

export function configErrorDetail(error: unknown): string {
  return error instanceof Error ? error.message : "AfterAuth config request failed.";
}
