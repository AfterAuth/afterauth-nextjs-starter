import assert from "node:assert/strict";
import test from "node:test";

import type { ConfigLoadResult } from "@/lib/activation-config";
import { buildSetupStatus, proofSummaryFromReceipt } from "@/lib/setup-status";
import type { DecisionReceipt } from "@/lib/decision";

test("missing runtime key blocks env without returning secret contents", () => {
  const status = buildSetupStatus({
    envPresent: false,
    configResult: configResult({
      ok: false,
      status: "setup_required",
      message: "Add AFTERAUTH_API_KEY to .env.local to load managed access config.",
    }),
  });

  assert.equal(status.state, "needs_env");
  assert.equal(status.envPresent, false);
  assert.equal(status.steps.env.state, "blocked");
  assert.equal(status.nextAction.kind, "open_dashboard_setup");
  assert.equal(JSON.stringify(status).includes("ak_test_"), false);
  assert.equal(JSON.stringify(status).includes("AFTERAUTH_API_KEY="), false);
});

test("missing runtime key overrides stale stored proof", () => {
  const status = buildSetupStatus({
    envPresent: false,
    configResult: configResult({
      ok: false,
      status: "setup_required",
      message: "Add AFTERAUTH_API_KEY to .env.local to load managed access config.",
    }),
    storedProof: {
      action: "research_annotation_api",
      receiptId: "dec_old",
      requestId: "req_old",
      environment: "test",
      completionEventType: "research_annotation_api_completed",
      completedAt: "2026-05-30T12:00:00.000Z",
    },
  });

  assert.equal(status.state, "needs_env");
  assert.equal(status.completionProof, true);
  assert.equal(status.steps.env.state, "blocked");
  assert.equal(status.steps.proof.state, "blocked");
  assert.equal(status.nextAction.kind, "open_dashboard_setup");
});

test("config error is distinct from ready-for-proof state", () => {
  const status = buildSetupStatus({
    envPresent: true,
    configResult: configResult({
      ok: false,
      status: "configuration_error",
      message: "AfterAuth could not load the activation config.",
    }),
  });

  assert.equal(status.state, "config_error");
  assert.equal(status.steps.dashboard.state, "error");
  assert.equal(status.steps.proof.state, "blocked");
});

test("missing activation config points to FounderOS install before proof", () => {
  const status = buildSetupStatus({
    envPresent: true,
    configResult: configResult({
      ok: false,
      status: "missing",
      message: "Activation config is missing or disabled for this action.",
    }),
  });

  assert.equal(status.state, "needs_dashboard_setup");
  assert.equal(status.configReady, false);
  assert.equal(status.configStatus, "missing");
  assert.equal(status.steps.dashboard.state, "blocked");
  assert.equal(status.steps.dashboard.label, "FounderOS sample config missing");
  assert.equal(status.steps.proof.state, "blocked");
  assert.equal(status.nextAction.kind, "install_founderos_config");
  assert.match(status.summary, /no FounderOS sample config yet. Install it from the dashboard/);
});

test("loaded config with no receipt is ready for proof, not complete", () => {
  const status = buildSetupStatus({
    envPresent: true,
    configResult: readyConfig(),
  });

  assert.equal(status.state, "ready_for_proof");
  assert.equal(status.configReady, true);
  assert.equal(status.receiptProof, false);
  assert.equal(status.completionProof, false);
  assert.equal(status.steps.proof.label, "Ready for proof");
  assert.equal(status.nextAction.kind, "run_sample_action");
});

test("decision-only receipt stays incomplete", () => {
  const status = buildSetupStatus({
    envPresent: true,
    configResult: readyConfig(),
    receipt: fakeReceipt({ completionEventType: null }),
  });

  assert.equal(status.state, "decision_only");
  assert.equal(status.receiptProof, true);
  assert.equal(status.completionProof, false);
  assert.match(status.steps.proof.detail, /completion/);
});

test("completion receipt marks setup complete and stores only non-secret proof summary", () => {
  const receipt = fakeReceipt({ completionEventType: "research_annotation_api_completed" });
  const status = buildSetupStatus({
    envPresent: true,
    configResult: readyConfig(),
    receipt,
  });

  assert.equal(status.state, "complete");
  assert.equal(status.completionProof, true);
  assert.equal(status.nextAction.kind, "review_proof");
  const proof = proofSummaryFromReceipt(receipt);
  assert.deepEqual(proof, {
    action: "research_annotation_api",
    receiptId: "dec_test",
    requestId: "req_test",
    environment: "test",
    completionEventType: "research_annotation_api_completed",
    completedAt: proof?.completedAt,
  });
  assert.equal(JSON.stringify(status).includes("ak_test_"), false);
});

function readyConfig(): ConfigLoadResult {
  return {
    ok: true,
    status: "ready",
    environment: "test",
    activationConfig: {
      action: {
        protectedActionKey: "research_annotation_api",
        label: "Classify research snippets",
        primaryVerb: "Classify snippets",
        unitSingular: "snippet",
        unitPlural: "snippets",
      },
      allowanceCopy: {
        empty: "No snippets used.",
        remainingTemplate: "{remaining} / {allowance} snippets left",
        exhausted: "No snippets left.",
      },
      statusCopy: {},
      milestones: [],
      reasonCopy: {},
    },
  };
}

function configResult(input: {
  ok: false;
  status: "setup_required" | "missing" | "configuration_error";
  message: string;
}): ConfigLoadResult {
  return {
    ok: input.ok,
    status: input.status,
    environment: "test",
    activationConfig: null,
    message: input.message,
  };
}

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
    createdAt: "2026-05-30T12:00:00.000Z",
    ...overrides,
  };
}

test("historical proof is displayed but never credited toward status", () => {
  const historical = {
    action: "research_annotation_api",
    receiptId: "dec_previous_key",
    requestId: "req_previous_key",
    environment: "test",
    completionEventType: "research_annotation_api_completed",
    completedAt: "2026-06-01T10:00:00.000Z",
  };
  const status = buildSetupStatus({
    envPresent: true,
    configResult: readyConfig(),
    historicalProof: historical,
  });

  assert.equal(status.state, "ready_for_proof");
  assert.equal(status.receiptProof, false);
  assert.equal(status.completionProof, false);
  assert.equal(status.proof, null);
  assert.deepEqual(status.historicalProof, historical);
});

test("current stored proof still completes setup and carries no historical line", () => {
  const status = buildSetupStatus({
    envPresent: true,
    configResult: readyConfig(),
    storedProof: {
      action: "research_annotation_api",
      receiptId: "dec_current",
      requestId: "req_current",
      environment: "test",
      completionEventType: "research_annotation_api_completed",
      completedAt: "2026-06-09T10:00:00.000Z",
    },
  });

  assert.equal(status.state, "complete");
  assert.equal(status.historicalProof, null);
});

test("mixed state names both facts and the one next move", () => {
  const status = buildSetupStatus({
    envPresent: true,
    configResult: configResult({
      ok: false,
      status: "missing",
      message: "FounderOS sample config is not installed for this Application.",
    }),
  });

  assert.equal(status.state, "needs_dashboard_setup");
  assert.match(status.summary, /key works/i);
  assert.match(status.summary, /install it from the dashboard/i);
  assert.equal(status.nextAction.kind, "install_founderos_config");
});

test("every state yields one summary sentence and exactly one next action", () => {
  const cases = [
    buildSetupStatus({ envPresent: false, configResult: configResult({ ok: false, status: "setup_required", message: "Add AFTERAUTH_API_KEY to .env.local to load managed access config." }) }),
    buildSetupStatus({ envPresent: true, configResult: configResult({ ok: false, status: "missing", message: "missing" }) }),
    buildSetupStatus({ envPresent: true, configResult: configResult({ ok: false, status: "configuration_error", message: "AfterAuth returned a configuration error." }) }),
    buildSetupStatus({ envPresent: true, configResult: readyConfig() }),
    buildSetupStatus({ envPresent: true, configResult: readyConfig(), receipt: fakeReceipt({ completionEventType: null }) }),
  ];

  for (const status of cases) {
    assert.ok(status.summary.trim().length > 0, `summary empty for ${status.state}`);
    assert.ok(status.nextAction.label.trim().length > 0, `nextAction label empty for ${status.state}`);
    assert.ok(status.nextAction.detail.trim().length > 0, `nextAction detail empty for ${status.state}`);
  }
});
