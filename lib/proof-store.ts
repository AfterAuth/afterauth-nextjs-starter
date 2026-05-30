import "server-only";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type { SetupProofSummary } from "@/lib/setup-status";

const proofDir = path.join(process.cwd(), ".afterauth-starter");
const proofPath = path.join(proofDir, "proof.json");

export async function readSetupProof(): Promise<SetupProofSummary | null> {
  try {
    const raw = await readFile(proofPath, "utf8");
    return parseSetupProof(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function writeSetupProof(proof: SetupProofSummary): Promise<SetupProofSummary> {
  await mkdir(proofDir, { recursive: true });
  await writeFile(proofPath, `${JSON.stringify(proof, null, 2)}\n`, "utf8");
  return proof;
}

function parseSetupProof(value: unknown): SetupProofSummary | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const proof = value as Partial<SetupProofSummary>;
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
  };
}
