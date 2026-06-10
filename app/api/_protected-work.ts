import { NextResponse } from "next/server";
import type { JsonObject } from "@afterauth/sdk";

import { afterAuthClient } from "@/lib/afterauth";
import { receiptFromDecision, configurationErrorFor } from "@/lib/decision";
import { demoUser } from "@/lib/demo-user";
import type { ProtectedWorkKey } from "@/lib/afterauth/protected-work";
import { protectedWorkByKey } from "@/lib/afterauth/protected-work";
import { readTrustState, trustSignals } from "@/lib/trust-state";
import { completeChallenge, viewChallenge } from "@/lib/challenge";
import { readChallengeState, writeChallengeState } from "@/lib/challenge-store";
import { computeKeyFingerprint, writeSetupProof } from "@/lib/proof-store";
import { getAfterAuthRuntimeEnvStatus } from "@/lib/runtime-env";
import { proofSummaryFromReceipt } from "@/lib/setup-status";

export async function runAfterAuthProtectedWork(workKey: ProtectedWorkKey) {
  const work = protectedWorkByKey(workKey);
  const runtimeEnv = getAfterAuthRuntimeEnvStatus();
  let afterauth;

  if (!runtimeEnv.present) {
    return NextResponse.json(
      {
        ok: false,
        setup: runtimeEnv.message,
      },
      { status: 500 },
    );
  }

  try {
    afterauth = afterAuthClient();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        setup: runtimeEnv.message,
      },
      { status: 500 },
    );
  }

  try {
    const trustState = await readTrustState();
    const challengeState = await readChallengeState();
    const decision = await afterauth.evaluateAction({
      action: work.key,
      userId: demoUser.id,
      requestedAmount: work.requestedAmount,
      signals: trustSignals(trustState),
      metadata: {
        starter: "afterauth-nextjs-starter",
        workspace: demoUser.workspace,
        ...work.metadata,
      },
    });

    const configurationError = configurationErrorFor(decision);
    const receipt = receiptFromDecision(decision);
    if (configurationError) {
      return NextResponse.json(
        {
          ok: false,
          setup: `AfterAuth returned ${configurationError}. Open dashboard setup, install or repair the FounderOS sample config for this Application, and use a test runtime key for the local starter.`,
          receipt,
          challenge: viewChallenge(challengeState, receipt),
        },
        { status: 409 },
      );
    }

    if (decision.approvedAmount < work.requestedAmount) {
      return NextResponse.json(
        {
          ok: false,
          error: "AfterAuth denied this protected work. The app-owned handler did not run.",
          receipt,
          challenge: viewChallenge(challengeState, receipt),
        },
        { status: 403 },
      );
    }

    const result = await work.run();

    await afterauth.reportCompletion({
      action: work.key,
      userId: demoUser.id,
      requestId: decision.requestId,
      decisionId: decision.id,
      metadata: {
        completionEventType: work.completionEventType,
        workspace: demoUser.workspace,
        ...work.metadata,
      } satisfies JsonObject,
    });

    const proof = proofSummaryFromReceipt(receipt);
    if (proof) {
      await writeSetupProof(proof, {
        keyFingerprint: computeKeyFingerprint(process.env.AFTERAUTH_API_KEY),
      });
    }

    const completedChallengeState = completeChallenge(challengeState, receipt);
    await writeChallengeState(completedChallengeState);

    return NextResponse.json({
      ok: true,
      work: {
        key: work.key,
        title: work.title,
        unit: work.unit,
        requestedAmount: work.requestedAmount,
        completionEventType: work.completionEventType,
      },
      result,
      receipt,
      challenge: viewChallenge(completedChallengeState, receipt),
      trust: trustState,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: "AfterAuth request failed.",
        detail: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 502 },
    );
  }
}
