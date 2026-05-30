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
  proof: SetupProofSummary | null;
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
}): SetupStatus {
  const receipt = input.receipt ?? null;
  const decisionProof = receiptHasDecisionProof(receipt) || Boolean(input.storedProof?.receiptId);
  const completionProof = receiptHasCompletionProof(receipt) || Boolean(input.storedProof?.completionEventType);
  const configReady = input.configResult.ok;
  const proofReady = input.envPresent && (configReady || input.configResult.status === "missing");
  const proof = input.storedProof ?? proofSummaryFromReceipt(receipt);

  const envStep = envStatus(input.envPresent);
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
    proof,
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

function envStatus(envPresent: boolean): SetupStatusStep {
  return envPresent
    ? {
        state: "done",
        label: "Server env present",
        detail: "The server can see an AfterAuth runtime key without exposing its value.",
      }
    : {
        state: "blocked",
        label: "Server env missing",
        detail: "Paste the dashboard `.env.local` handoff into the app root before loading config or running work.",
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
      state: "done",
      label: "Dashboard config missing",
      detail: input.configResult.message,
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

  if (input.proofReady) {
    return {
      state: "pending",
      label: "Ready for proof",
      detail: "Run either sample protected action to create the first decision and completion receipt.",
    };
  }

  return {
    state: "blocked",
    label: "Proof blocked",
    detail: "Load dashboard config and server env before creating receipt proof.",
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
  if (input.completionProof) return "complete";
  if (input.decisionProof) return "decision_only";
  if (!input.envPresent) return "needs_env";
  if (input.proofReady) return "ready_for_proof";
  if (input.configStatus === "configuration_error") return "config_error";
  if (input.configStatus === "missing" || input.configStatus === "setup_required") return "needs_dashboard_setup";
  return "unknown";
}

function summaryForState(state: SetupStatus["state"], configResult: ConfigLoadResult): string {
  switch (state) {
    case "complete":
      return "Setup complete: dashboard config, server env, decision receipt, and completion evidence are present.";
    case "decision_only":
      return "Decision receipt found; completion evidence is still required.";
    case "ready_for_proof":
      if (configResult.status === "missing") {
        return "Server env is ready. Activation config is missing or disabled, so the starter is using fallback access copy; run a sample action to create receipt proof.";
      }
      return "Dashboard config and server env are ready. Run a sample action to create receipt proof.";
    case "needs_env":
      return "Add the server-only runtime key handoff before setup can continue.";
    case "needs_dashboard_setup":
      return configResult.message ?? "Dashboard setup is still required.";
    case "config_error":
      return configResult.message ?? "AfterAuth could not load setup status.";
    case "unknown":
    default:
      return "Setup status is unknown. Refresh after checking dashboard config and env.";
  }
}
