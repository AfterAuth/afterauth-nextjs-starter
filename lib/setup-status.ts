import type { ConfigLoadResult } from "@/lib/activation-config";
import { receiptHasCompletionProof, receiptHasDecisionProof } from "@/lib/challenge";
import type { DecisionReceipt } from "@/lib/decision";

export type SetupStepState = "done" | "pending" | "blocked" | "error" | "unknown";

export type SetupProofSummary = {
  action: string;
  receiptId: string;
  requestId: string;
  environment: string | null;
  completionEventType: string;
  completedAt: string;
};

export type SetupStatus = {
  envPresent: boolean;
  configReady: boolean;
  configStatus: ConfigLoadResult["status"];
  receiptProof: boolean;
  completionProof: boolean;
  state:
    | "needs_env"
    | "needs_dashboard_setup"
    | "config_error"
    | "ready_for_proof"
    | "decision_only"
    | "complete"
    | "unknown";
  summary: string;
  steps: {
    dashboard: SetupStatusStep;
    env: SetupStatusStep;
    proof: SetupStatusStep;
  };
  nextAction: SetupNextAction;
  proof: SetupProofSummary | null;
  /**
   * Proof earned by a previous runtime key. Displayed as a muted historical
   * line; never credited toward receiptProof/completionProof or state.
   */
  historicalProof: SetupProofSummary | null;
};

export type SetupNextAction = {
  kind:
    | "open_dashboard_setup"
    | "install_founderos_config"
    | "run_sample_action"
    | "finish_protected_work"
    | "review_proof"
    | "check_status";
  label: string;
  detail: string;
};

export type SetupStatusStep = {
  state: SetupStepState;
  label: string;
  detail: string;
};

export function buildSetupStatus(input: {
  envPresent: boolean;
  configResult: ConfigLoadResult;
  receipt?: DecisionReceipt | null;
  storedProof?: SetupProofSummary | null;
  historicalProof?: SetupProofSummary | null;
}): SetupStatus {
  const receipt = input.receipt ?? null;
  const decisionProof = receiptHasDecisionProof(receipt) || Boolean(input.storedProof?.receiptId);
  const completionProof = receiptHasCompletionProof(receipt) || Boolean(input.storedProof?.completionEventType);
  const configReady = input.configResult.ok;
  const proofReady = input.envPresent && configReady;
  const proof = input.storedProof ?? proofSummaryFromReceipt(receipt);

  const envStep = envStatus({
    envPresent: input.envPresent,
    detail: !input.envPresent && input.configResult.status === "setup_required"
      ? input.configResult.message
      : undefined,
  });
  const dashboardStep = dashboardStatus({ configResult: input.configResult, envPresent: input.envPresent });
  const proofStep = proofStatus({
    proofReady,
    decisionProof,
    completionProof,
    receipt,
    storedProof: input.storedProof ?? null,
  });
  const state = overallState({
    envPresent: input.envPresent,
    configReady,
    proofReady,
    configStatus: input.configResult.status,
    decisionProof,
    completionProof,
  });

  return {
    envPresent: input.envPresent,
    configReady,
    configStatus: input.configResult.status,
    receiptProof: decisionProof,
    completionProof,
    state,
    summary: summaryForState(state, input.configResult),
    steps: {
      dashboard: dashboardStep,
      env: envStep,
      proof: proofStep,
    },
    nextAction: nextActionForState(state, input.configResult),
    proof,
    historicalProof: input.historicalProof ?? null,
  };
}

export function proofSummaryFromReceipt(receipt: DecisionReceipt | null): SetupProofSummary | null {
  if (!receiptHasCompletionProof(receipt) || !receipt?.completionEventType) return null;

  return {
    action: receipt.action,
    receiptId: receipt.id,
    requestId: receipt.requestId,
    environment: receipt.environment,
    completionEventType: receipt.completionEventType,
    completedAt: new Date().toISOString(),
  };
}

function envStatus(input: { envPresent: boolean; detail?: string | null }): SetupStatusStep {
  return input.envPresent
    ? {
        state: "done",
        label: "Server env present",
        detail: "The server can see an AfterAuth runtime key without exposing its value.",
      }
    : {
        state: "blocked",
        label: "Server env missing",
        detail: input.detail ?? "Paste the dashboard `.env.local` handoff into the app root before loading config or running work.",
      };
}

function dashboardStatus(input: {
  configResult: ConfigLoadResult;
  envPresent: boolean;
}): SetupStatusStep {
  if (input.configResult.ok) {
    return {
      state: "done",
      label: "Dashboard config loaded",
      detail: "The selected FounderOS activation config is available for this server runtime key.",
    };
  }

  if (!input.envPresent || input.configResult.status === "setup_required") {
    return {
      state: "pending",
      label: "Dashboard config waiting",
      detail: input.configResult.message,
    };
  }

  if (input.configResult.status === "missing") {
    return {
      state: "blocked",
      label: "FounderOS sample config missing",
      detail: "Install the FounderOS sample config for this Application so the starter can load protected actions, test bindings, and managed access copy.",
    };
  }

  return {
    state: "error",
    label: "Dashboard config error",
    detail: input.configResult.message,
  };
}

function proofStatus(input: {
  proofReady: boolean;
  decisionProof: boolean;
  completionProof: boolean;
  receipt: DecisionReceipt | null;
  storedProof: SetupProofSummary | null;
}): SetupStatusStep {
  if (!input.proofReady) {
    return {
      state: "blocked",
      label: "Proof blocked",
      detail: "Load dashboard config and server env before creating receipt proof.",
    };
  }

  if (input.completionProof) {
    const receiptId = input.storedProof?.receiptId ?? input.receipt?.id;
    return {
      state: "done",
      label: "Receipt proof complete",
      detail: receiptId
        ? `Decision and completion evidence exist for receipt ${receiptId}.`
        : "Decision and completion evidence exist.",
    };
  }

  if (input.decisionProof) {
    return {
      state: "pending",
      label: "Decision received",
      detail: "AfterAuth returned a decision receipt. Run the protected work through completion before calling setup done.",
    };
  }

  return {
    state: "pending",
    label: "Ready for proof",
    detail: "Run either sample protected action to create the first decision and completion receipt.",
  };
}

function overallState(input: {
  envPresent: boolean;
  configReady: boolean;
  proofReady: boolean;
  configStatus: ConfigLoadResult["status"];
  decisionProof: boolean;
  completionProof: boolean;
}): SetupStatus["state"] {
  if (!input.envPresent) return "needs_env";
  if (input.configStatus === "configuration_error") return "config_error";
  if (input.configStatus === "missing" || input.configStatus === "setup_required") return "needs_dashboard_setup";
  if (input.completionProof) return "complete";
  if (input.decisionProof) return "decision_only";
  if (input.proofReady) return "ready_for_proof";
  return "unknown";
}

function summaryForState(state: SetupStatus["state"], configResult: ConfigLoadResult): string {
  switch (state) {
    case "complete":
      return "Setup complete: dashboard config, server env, decision receipt, and completion evidence are present.";
    case "decision_only":
      return "AfterAuth approved the request, but the work has not reported completion yet. Finish the sample action to complete the proof.";
    case "ready_for_proof":
      return "Dashboard config and server env are ready. Run a sample action to create receipt proof.";
    case "needs_env":
      return "Paste the .env.local handoff from the dashboard into the starter root, then restart the starter.";
    case "needs_dashboard_setup":
      if (configResult.status === "missing") {
        return "Your key works, but this Application has no FounderOS sample config yet. Install it from the dashboard, then return here.";
      }
      return configResult.message ?? "Dashboard setup is still required.";
    case "config_error":
      return configResult.message ?? "AfterAuth could not load setup status.";
    case "unknown":
    default:
      return "Setup status is unknown. Refresh after checking dashboard config and env.";
  }
}

function nextActionForState(
  state: SetupStatus["state"],
  configResult: ConfigLoadResult,
): SetupNextAction {
  switch (state) {
    case "needs_env":
      return {
        kind: "open_dashboard_setup",
        label: "Open dashboard setup",
        detail: "Create or select an Application, create a test runtime key, then copy the server-only `.env.local` handoff.",
      };
    case "needs_dashboard_setup":
      if (configResult.status === "missing") {
        return {
          kind: "install_founderos_config",
          label: "Install FounderOS sample config",
          detail: "The local server key is present, but the dashboard-owned FounderOS protected actions, bindings, and activation config are missing.",
        };
      }
      return {
        kind: "open_dashboard_setup",
        label: "Open dashboard setup",
        detail: "Finish the dashboard-owned setup before running local proof.",
      };
    case "ready_for_proof":
      return {
        kind: "run_sample_action",
        label: "Run the first protected action",
        detail: "Create a decision receipt and completion event from the starter.",
      };
    case "decision_only":
      return {
        kind: "finish_protected_work",
        label: "Finish protected work",
        detail: "A decision exists; completion evidence is still required before setup is complete.",
      };
    case "complete":
      return {
        kind: "review_proof",
        label: "Review ready proof",
        detail: "Dashboard config, server env, decision receipt, and completion evidence are present.",
      };
    case "config_error":
    case "unknown":
    default:
      return {
        kind: "check_status",
        label: "Check setup status",
        detail: "Refresh after checking dashboard config and the local server environment.",
      };
  }
}
