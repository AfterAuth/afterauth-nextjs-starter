import "server-only";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { parseSetupProof, type StoredSetupProof } from "@/lib/proof-identity";
import type { SetupProofSummary } from "@/lib/setup-status";

export { classifyStoredProof, computeKeyFingerprint, type StoredProofClass, type StoredSetupProof } from "@/lib/proof-identity";

const proofDir = path.join(process.cwd(), ".afterauth-starter");
const proofPath = path.join(proofDir, "proof.json");

export async function readSetupProof(): Promise<StoredSetupProof | null> {
  try {
    const raw = await readFile(proofPath, "utf8");
    return parseSetupProof(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function writeSetupProof(
  proof: SetupProofSummary,
  options: { keyFingerprint?: string | null } = {},
): Promise<StoredSetupProof> {
  const stored: StoredSetupProof = {
    ...proof,
    keyFingerprint: options.keyFingerprint ?? null,
  };
  await mkdir(proofDir, { recursive: true });
  await writeFile(proofPath, `${JSON.stringify(stored, null, 2)}\n`, "utf8");
  return stored;
}
