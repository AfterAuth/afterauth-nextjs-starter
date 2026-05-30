import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  type ChallengeState,
  type ChallengeAdjustment,
  CHALLENGE_DISCOVERY_NOTE,
  initialChallengeState,
} from "@/lib/challenge";

const challengeDir = path.join(process.cwd(), ".afterauth-challenge");
const challengeStatePath = path.join(challengeDir, "state.json");

export async function readChallengeState(): Promise<ChallengeState> {
  try {
    const raw = await readFile(challengeStatePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<ChallengeState>;

    return {
      startedAt: typeof parsed.startedAt === "string" ? parsed.startedAt : null,
      completedAt: typeof parsed.completedAt === "string" ? parsed.completedAt : null,
      discoveryNote: typeof parsed.discoveryNote === "string" ? parsed.discoveryNote : CHALLENGE_DISCOVERY_NOTE,
      extraMs: typeof parsed.extraMs === "number" ? parsed.extraMs : 0,
      snoozeCount: typeof parsed.snoozeCount === "number" ? parsed.snoozeCount : 0,
      adjustments: Array.isArray(parsed.adjustments) ? (parsed.adjustments as ChallengeAdjustment[]) : [],
    };
  } catch {
    return initialChallengeState();
  }
}

export async function writeChallengeState(state: ChallengeState): Promise<ChallengeState> {
  await mkdir(challengeDir, { recursive: true });
  await writeFile(challengeStatePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  return state;
}
