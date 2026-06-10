import { createHash } from "node:crypto";

import type { SetupProofSummary } from "@/lib/setup-status";

/**
 * A proof summary as persisted on disk. `keyFingerprint` binds the proof to
 * the runtime key that earned it; proofs without a matching fingerprint are
 * displayed as historical and never credited toward setup status.
 */
export type StoredSetupProof = SetupProofSummary & {
  keyFingerprint: string | null;
};

export type StoredProofClass = "current" | "historical";

export function computeKeyFingerprint(rawKey: string | null | undefined): string | null {
  if (!rawKey) return null;
  return createHash("sha256").update(rawKey).digest("hex").slice(0, 12);
}

export function classifyStoredProof(
  proof: StoredSetupProof | null,
  currentKeyFingerprint: string | null,
): StoredProofClass | null {
  if (!proof) return null;
  if (!proof.keyFingerprint || !currentKeyFingerprint) return "historical";
  return proof.keyFingerprint === currentKeyFingerprint ? "current" : "historical";
}

export function parseSetupProof(value: unknown): StoredSetupProof | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const proof = value as Partial<StoredSetupProof>;
  if (
    typeof proof.action !== "string"
    || typeof proof.receiptId !== "string"
    || typeof proof.requestId !== "string"
    || typeof proof.completionEventType !== "string"
    || typeof proof.completedAt !== "string"
  ) {
    return null;
  }

  return {
    action: proof.action,
    receiptId: proof.receiptId,
    requestId: proof.requestId,
    environment: typeof proof.environment === "string" ? proof.environment : null,
    completionEventType: proof.completionEventType,
    completedAt: proof.completedAt,
    keyFingerprint: typeof proof.keyFingerprint === "string" ? proof.keyFingerprint : null,
  };
}
