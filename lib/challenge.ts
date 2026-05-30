import type { DecisionReceipt } from "@/lib/decision";

export const CHALLENGE_WINDOW_MS = 2 * 60 * 1000;
export const CHALLENGE_SNOOZE_MS = 60 * 1000;

export type ChallengeStatus = "not_started" | "running" | "decision_only" | "complete" | "expired";

export type ChallengeAdjustment = {
  id: string;
  kind: "snooze";
  amountMs: number;
  createdAt: string;
  undoneAt: string | null;
};

export type ChallengeState = {
  startedAt: string | null;
  completedAt: string | null;
  discoveryNote: string;
  extraMs: number;
  snoozeCount: number;
  adjustments: ChallengeAdjustment[];
};

export type ChallengeView = ChallengeState & {
  status: ChallengeStatus;
  elapsedMs: number | null;
  remainingMs: number | null;
  totalWindowMs: number;
  canUndoTime: boolean;
  proofSummary: string;
};

export const CHALLENGE_DISCOVERY_NOTE =
  "Oh, you found me. Please don't tell anybody; keep it to yourself. This file only anchors your local demo timer.";

export function initialChallengeState(): ChallengeState {
  return {
    startedAt: null,
    completedAt: null,
    discoveryNote: CHALLENGE_DISCOVERY_NOTE,
    extraMs: 0,
    snoozeCount: 0,
    adjustments: [],
  };
}

export function startChallenge(state: ChallengeState, now = new Date()): ChallengeState {
  if (state.startedAt) return normalizeChallengeState(state);

  return {
    ...normalizeChallengeState(state),
    startedAt: now.toISOString(),
  };
}

export function addChallengeTime(state: ChallengeState, now = new Date()): ChallengeState {
  const normalized = normalizeChallengeState(state);
  if (!normalized.startedAt || normalized.completedAt) return normalized;
  const adjustment: ChallengeAdjustment = {
    id: `snooze-${now.getTime()}-${normalized.adjustments.length + 1}`,
    kind: "snooze",
    amountMs: CHALLENGE_SNOOZE_MS,
    createdAt: now.toISOString(),
    undoneAt: null,
  };

  return withDerivedAdjustmentTotals({
    ...normalized,
    adjustments: [...normalized.adjustments, adjustment],
  });
}

export function undoChallengeTime(state: ChallengeState, now = new Date()): ChallengeState {
  const normalized = normalizeChallengeState(state);
  if (!canUndoChallengeTime(normalized, now)) return normalized;

  const latestActive = latestActiveSnooze(normalized.adjustments);
  if (!latestActive) return normalized;

  return withDerivedAdjustmentTotals({
    ...normalized,
    adjustments: normalized.adjustments.map((adjustment) =>
      adjustment.id === latestActive.id ? { ...adjustment, undoneAt: now.toISOString() } : adjustment,
    ),
  });
}

export function completeChallenge(state: ChallengeState, receipt: DecisionReceipt | null, now = new Date()): ChallengeState {
  const normalized = normalizeChallengeState(state);
  if (!receiptHasCompletionProof(receipt)) return normalized;

  return {
    ...normalized,
    startedAt: normalized.startedAt ?? now.toISOString(),
    completedAt: normalized.completedAt ?? now.toISOString(),
  };
}

export function viewChallenge(state: ChallengeState, receipt: DecisionReceipt | null, now = new Date()): ChallengeView {
  const normalized = normalizeChallengeState(completeChallenge(state, receipt, now));
  const startedAt = normalized.startedAt ? Date.parse(normalized.startedAt) : null;
  const completedAt = normalized.completedAt ? Date.parse(normalized.completedAt) : null;
  const totalWindowMs = CHALLENGE_WINDOW_MS + normalized.extraMs;
  const elapsedMs = startedAt === null ? null : Math.max(0, (completedAt ?? now.getTime()) - startedAt);
  const remainingMs = elapsedMs === null ? null : Math.max(0, totalWindowMs - elapsedMs);
  const status = challengeStatus({ state: normalized, receipt, elapsedMs, totalWindowMs });

  return {
    ...normalized,
    status,
    elapsedMs,
    remainingMs,
    totalWindowMs,
    canUndoTime: canUndoChallengeTime(normalized, now),
    proofSummary: challengeProofSummary(status),
  };
}

export function receiptHasDecisionProof(receipt: DecisionReceipt | null): boolean {
  return Boolean(receipt?.id && receipt?.requestId);
}

export function receiptHasCompletionProof(receipt: DecisionReceipt | null): boolean {
  return Boolean(receiptHasDecisionProof(receipt) && receipt?.completionEventType && receipt?.approvedAmount > 0);
}

function normalizeChallengeState(state: ChallengeState): ChallengeState {
  return withDerivedAdjustmentTotals({
    startedAt: state.startedAt ?? null,
    completedAt: state.completedAt ?? null,
    discoveryNote: state.discoveryNote || CHALLENGE_DISCOVERY_NOTE,
    extraMs: positiveNumber(state.extraMs),
    snoozeCount: positiveNumber(state.snoozeCount),
    adjustments: normalizeAdjustments(state),
  });
}

function challengeStatus(input: {
  state: ChallengeState;
  receipt: DecisionReceipt | null;
  elapsedMs: number | null;
  totalWindowMs: number;
}): ChallengeStatus {
  if (input.state.completedAt) return "complete";
  if (receiptHasDecisionProof(input.receipt)) return "decision_only";
  if (!input.state.startedAt) return "not_started";
  if (input.elapsedMs !== null && input.elapsedMs > input.totalWindowMs) return "expired";
  return "running";
}

function canUndoChallengeTime(state: ChallengeState, now: Date): boolean {
  if (!state.startedAt || state.completedAt) return false;
  const latestActive = latestActiveSnooze(state.adjustments);
  if (!latestActive) return false;

  const startedAt = Date.parse(state.startedAt);
  const elapsedMs = Math.max(0, now.getTime() - startedAt);
  const totalWindowMs = CHALLENGE_WINDOW_MS + activeAdjustmentTotal(state.adjustments);
  const remainingMs = Math.max(0, totalWindowMs - elapsedMs);

  return remainingMs >= latestActive.amountMs;
}

function positiveNumber(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

function normalizeAdjustments(state: ChallengeState): ChallengeAdjustment[] {
  const hasLegacyAggregate = positiveNumber(state.snoozeCount) > 0 || positiveNumber(state.extraMs) > 0;
  if (Array.isArray(state.adjustments) && (state.adjustments.length > 0 || !hasLegacyAggregate)) {
    return state.adjustments.flatMap((adjustment) => normalizeAdjustment(adjustment));
  }

  const legacySnoozeCount = positiveNumber(state.snoozeCount);
  const legacyExtraMs = positiveNumber(state.extraMs);
  const legacyCount = Math.max(legacySnoozeCount, Math.floor(legacyExtraMs / CHALLENGE_SNOOZE_MS));
  const createdAt = state.startedAt ?? new Date(0).toISOString();

  return Array.from({ length: legacyCount }, (_, index) => ({
    id: `legacy-snooze-${index + 1}`,
    kind: "snooze" as const,
    amountMs: CHALLENGE_SNOOZE_MS,
    createdAt,
    undoneAt: null,
  }));
}

function normalizeAdjustment(adjustment: Partial<ChallengeAdjustment>): ChallengeAdjustment[] {
  const amountMs = positiveNumber(adjustment.amountMs);
  if (adjustment.kind !== "snooze" || amountMs <= 0) return [];

  return [
    {
      id: typeof adjustment.id === "string" && adjustment.id ? adjustment.id : `snooze-${adjustment.createdAt ?? "unknown"}`,
      kind: "snooze",
      amountMs,
      createdAt: typeof adjustment.createdAt === "string" ? adjustment.createdAt : new Date(0).toISOString(),
      undoneAt: typeof adjustment.undoneAt === "string" ? adjustment.undoneAt : null,
    },
  ];
}

function withDerivedAdjustmentTotals(state: ChallengeState): ChallengeState {
  const activeAdjustments = state.adjustments.filter((adjustment) => adjustment.undoneAt === null);

  return {
    ...state,
    extraMs: activeAdjustmentTotal(state.adjustments),
    snoozeCount: activeAdjustments.length,
  };
}

function activeAdjustmentTotal(adjustments: ChallengeAdjustment[]): number {
  return adjustments.reduce((total, adjustment) => (adjustment.undoneAt === null ? total + adjustment.amountMs : total), 0);
}

function latestActiveSnooze(adjustments: ChallengeAdjustment[]): ChallengeAdjustment | null {
  return adjustments.findLast((adjustment) => adjustment.kind === "snooze" && adjustment.undoneAt === null) ?? null;
}

function challengeProofSummary(status: ChallengeStatus): string {
  switch (status) {
    case "complete":
      return "Receipt proof found: AfterAuth allowed protected work and completion evidence exists.";
    case "decision_only":
      return "Decision receipt found. Run the protected action through completion before calling it done.";
    case "expired":
      return "Timer expired locally. Delete the local challenge file to reset the timer; receipt proof still comes from AfterAuth.";
    case "running":
      return "Timer is running. Trigger a protected action and look for receipt-backed completion proof.";
    case "not_started":
    default:
      return "Start when your dashboard setup and server-only env handoff are ready.";
  }
}
