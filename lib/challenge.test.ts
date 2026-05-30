import assert from "node:assert/strict";
import test from "node:test";

import {
  CHALLENGE_DISCOVERY_NOTE,
  addChallengeTime,
  CHALLENGE_SNOOZE_MS,
  initialChallengeState,
  startChallenge,
  undoChallengeTime,
  viewChallenge,
} from "@/lib/challenge";
import type { DecisionReceipt } from "@/lib/decision";

const now = new Date("2026-05-30T12:00:00.000Z");

test("starting the challenge persists local start time and discovery copy", () => {
  const state = startChallenge(initialChallengeState(), now);

  assert.equal(state.startedAt, now.toISOString());
  assert.equal(state.completedAt, null);
  assert.equal(state.discoveryNote, CHALLENGE_DISCOVERY_NOTE);
  assert.equal(state.extraMs, 0);
  assert.equal(state.snoozeCount, 0);
});

test("timer-only state never creates proof", () => {
  const view = viewChallenge(startChallenge(initialChallengeState(), now), null, now);

  assert.equal(view.status, "running");
  assert.match(view.proofSummary, /Trigger a protected action/);
});

test("decision-only receipt is not a complete challenge", () => {
  const receipt = fakeReceipt({ completionEventType: null });
  const view = viewChallenge(startChallenge(initialChallengeState(), now), receipt, now);

  assert.equal(view.status, "decision_only");
  assert.match(view.proofSummary, /Run the protected action through completion/);
});

test("approved completion receipt marks the challenge complete", () => {
  const receipt = fakeReceipt({ completionEventType: "research_annotation_api_completed" });
  const view = viewChallenge(startChallenge(initialChallengeState(), now), receipt, now);

  assert.equal(view.status, "complete");
  assert.equal(view.completedAt, now.toISOString());
  assert.match(view.proofSummary, /completion evidence exists/);
});

test("completed local challenge remains complete after receipt is no longer in memory", () => {
  const receipt = fakeReceipt({ completionEventType: "research_annotation_api_completed" });
  const completed = viewChallenge(startChallenge(initialChallengeState(), now), receipt, now);
  const refreshed = viewChallenge(completed, null, now);

  assert.equal(refreshed.status, "complete");
  assert.match(refreshed.proofSummary, /completion evidence exists/);
});

test("adding time extends the local challenge without changing proof semantics", () => {
  const state = addChallengeTime(startChallenge(initialChallengeState(), now), new Date("2026-05-30T12:00:15.000Z"));
  const view = viewChallenge(state, null, new Date("2026-05-30T12:01:30.000Z"));

  assert.equal(state.extraMs, 60_000);
  assert.equal(state.snoozeCount, 1);
  assert.equal(state.adjustments.length, 1);
  assert.equal(state.adjustments[0]?.amountMs, CHALLENGE_SNOOZE_MS);
  assert.equal(state.adjustments[0]?.undoneAt, null);
  assert.equal(view.status, "running");
  assert.equal(view.remainingMs, 90_000);
  assert.equal(view.canUndoTime, true);
});

test("adding time early can be undone before the slack is consumed", () => {
  const started = startChallenge(initialChallengeState(), now);
  const snoozed = addChallengeTime(started, new Date("2026-05-30T12:00:15.000Z"));
  const snoozedView = viewChallenge(snoozed, null, new Date("2026-05-30T12:00:15.000Z"));

  assert.equal(snoozedView.totalWindowMs, 180_000);
  assert.equal(snoozedView.remainingMs, 165_000);
  assert.equal(snoozedView.canUndoTime, true);

  const undone = undoChallengeTime(snoozed, new Date("2026-05-30T12:00:15.000Z"));
  const undoneView = viewChallenge(undone, null, new Date("2026-05-30T12:00:15.000Z"));

  assert.equal(undone.extraMs, 0);
  assert.equal(undone.snoozeCount, 0);
  assert.equal(undone.adjustments.length, 1);
  assert.match(undone.adjustments[0]?.undoneAt ?? "", /^2026-05-30T12:00:15\.000Z$/);
  assert.equal(undoneView.totalWindowMs, 120_000);
  assert.equal(undoneView.remainingMs, 105_000);
});

test("undoing added time removes only one minute while the shorter deadline is still valid", () => {
  const state = addChallengeTime(
    addChallengeTime(startChallenge(initialChallengeState(), now), new Date("2026-05-30T12:00:15.000Z")),
    new Date("2026-05-30T12:00:30.000Z"),
  );
  const undone = undoChallengeTime(state, new Date("2026-05-30T12:02:30.000Z"));
  const view = viewChallenge(undone, null, new Date("2026-05-30T12:02:30.000Z"));

  assert.equal(undone.extraMs, 60_000);
  assert.equal(undone.snoozeCount, 1);
  assert.equal(undone.adjustments.filter((adjustment) => adjustment.undoneAt === null).length, 1);
  assert.equal(view.remainingMs, 30_000);
});

test("undoing added time is blocked after the shorter deadline has passed", () => {
  const state = addChallengeTime(startChallenge(initialChallengeState(), now), new Date("2026-05-30T12:00:15.000Z"));
  const undone = undoChallengeTime(state, new Date("2026-05-30T12:02:30.000Z"));

  assert.equal(undone.extraMs, 60_000);
  assert.equal(undone.snoozeCount, 1);
  assert.equal(undone.adjustments[0]?.undoneAt, null);
  assert.equal(viewChallenge(undone, null, new Date("2026-05-30T12:02:30.000Z")).canUndoTime, false);
});

test("multiple snoozes can only undo unconsumed added minutes", () => {
  const started = startChallenge(initialChallengeState(), now);
  const plusOne = addChallengeTime(started, new Date("2026-05-30T12:00:05.000Z"));
  const plusTwo = addChallengeTime(plusOne, new Date("2026-05-30T12:00:10.000Z"));
  const plusThree = addChallengeTime(plusTwo, new Date("2026-05-30T12:00:15.000Z"));

  const atTwoTwenty = new Date("2026-05-30T12:02:20.000Z");
  assert.equal(viewChallenge(plusThree, null, atTwoTwenty).remainingMs, 160_000);

  const undoOne = undoChallengeTime(plusThree, atTwoTwenty);
  const undoOneView = viewChallenge(undoOne, null, atTwoTwenty);
  assert.equal(undoOneView.totalWindowMs, 240_000);
  assert.equal(undoOneView.remainingMs, 100_000);
  assert.equal(undoOneView.canUndoTime, true);

  const undoTwo = undoChallengeTime(undoOne, atTwoTwenty);
  const undoTwoView = viewChallenge(undoTwo, null, atTwoTwenty);
  assert.equal(undoTwoView.totalWindowMs, 180_000);
  assert.equal(undoTwoView.remainingMs, 40_000);
  assert.equal(undoTwoView.canUndoTime, false);

  const undoThree = undoChallengeTime(undoTwo, atTwoTwenty);
  assert.deepEqual(undoThree, undoTwo);
});

test("expired clock can be rescued by add time but still cannot undo consumed slack", () => {
  const started = startChallenge(initialChallengeState(), now);
  const expiredView = viewChallenge(started, null, new Date("2026-05-30T12:02:30.000Z"));

  assert.equal(expiredView.status, "expired");
  assert.equal(expiredView.remainingMs, 0);

  const rescued = addChallengeTime(started, new Date("2026-05-30T12:02:30.000Z"));
  const rescuedView = viewChallenge(rescued, null, new Date("2026-05-30T12:02:30.000Z"));

  assert.equal(rescuedView.status, "running");
  assert.equal(rescuedView.remainingMs, 30_000);
  assert.equal(rescuedView.canUndoTime, false);
  assert.deepEqual(undoChallengeTime(rescued, new Date("2026-05-30T12:02:30.000Z")), rescued);
});

test("legacy aggregate state is normalized into an inspectable snooze ledger", () => {
  const legacyState = {
    ...startChallenge(initialChallengeState(), now),
    extraMs: 120_000,
    snoozeCount: 2,
  };

  const view = viewChallenge(legacyState, null, new Date("2026-05-30T12:00:30.000Z"));

  assert.equal(view.extraMs, 120_000);
  assert.equal(view.snoozeCount, 2);
  assert.equal(view.adjustments.length, 2);
  assert.equal(view.adjustments[0]?.id, "legacy-snooze-1");
  assert.equal(view.adjustments[1]?.id, "legacy-snooze-2");
});

function fakeReceipt(overrides: Partial<DecisionReceipt> = {}): DecisionReceipt {
  return {
    id: "dec_test",
    requestId: "req_test",
    action: "research_annotation_api",
    outcome: "allow",
    requestedAmount: 1,
    approvedAmount: 1,
    reasonCodes: ["matched_policy"],
    policyId: "pol_test",
    policyBindingId: "bind_test",
    matchedRule: "Baseline weekly allowance",
    environment: "test",
    remainingAmount: 99,
    allowanceAmount: 100,
    periodKey: "week:2026-05-30",
    matchedConditions: [],
    milestoneEventType: null,
    completionEventType: "research_annotation_api_completed",
    summary: "Allowed by baseline rule.",
    raw: null,
    configurationError: null,
    createdAt: now.toISOString(),
    ...overrides,
  };
}
