import { NextResponse } from "next/server";

import { addChallengeTime, startChallenge, undoChallengeTime, viewChallenge } from "@/lib/challenge";
import { readChallengeState, writeChallengeState } from "@/lib/challenge-store";

export async function GET() {
  const state = await readChallengeState();
  return NextResponse.json({ ok: true, challenge: viewChallenge(state, null) });
}

export async function POST() {
  const state = await readChallengeState();
  const nextState = await writeChallengeState(startChallenge(state));
  return NextResponse.json({ ok: true, challenge: viewChallenge(nextState, null) });
}

export async function PATCH() {
  const state = await readChallengeState();
  const nextState = await writeChallengeState(addChallengeTime(state));
  return NextResponse.json({ ok: true, challenge: viewChallenge(nextState, null) });
}

export async function DELETE() {
  const state = await readChallengeState();
  const nextState = await writeChallengeState(undoChallengeTime(state));
  return NextResponse.json({ ok: true, challenge: viewChallenge(nextState, null) });
}
