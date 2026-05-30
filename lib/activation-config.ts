import type { ProtectedWorkDefinition } from "@/lib/afterauth/protected-work";

export type ManagedMilestone = {
  id: string;
  kind: "signal" | "event" | "grant" | "operator" | "external";
  label: string;
  description: string;
  mapsTo: {
    signal?: Record<string, unknown>;
    eventType?: string;
    grantReason?: string;
    externalUrl?: string;
  };
  stateCopy?: {
    available?: string;
    completed?: string;
    pending?: string;
    unavailable?: string;
  };
};

export type ManagedActivationConfig = {
  action: {
    protectedActionKey?: string;
    label: string;
    primaryVerb: string;
    unitSingular: string;
    unitPlural: string;
  };
  allowanceCopy: {
    empty: string;
    remainingTemplate: string;
    exhausted: string;
  };
  statusCopy: Record<string, string>;
  milestones: ManagedMilestone[];
  reasonCopy: Record<string, string>;
  developerDetailsDefault?: "hidden" | "collapsed" | "open";
  displayMode?: "compact" | "full";
  appearanceMode?: "system" | "light" | "dark";
};

export type ConfigLoadResult =
  | {
      ok: true;
      status: "ready";
      environment: "test" | "live";
      activationConfig: ManagedActivationConfig;
      message?: string;
    }
  | {
      ok: false;
      status: "setup_required" | "missing" | "configuration_error";
      environment: "test" | "live";
      activationConfig: null;
      message: string;
    };

export function fallbackConfigForAction(action: ProtectedWorkDefinition): ManagedActivationConfig {
  return {
    action: {
      protectedActionKey: action.key,
      label: action.title,
      primaryVerb: action.key === "research_annotation_api" ? "Classify snippets" : "Generate brief",
      unitSingular: action.unit,
      unitPlural: `${action.unit}s`,
    },
    allowanceCopy: {
      empty: `No ${action.unit}s used in this window yet.`,
      remainingTemplate: `{remaining} / {allowance} ${action.unit}s left this period`,
      exhausted: `This ${action.unit} allowance is exhausted.`,
    },
    statusCopy: {
      no_config: "AfterAuth managed access config is not available yet.",
      setup_required: "This action needs a runtime key and active binding.",
      no_receipt: `Run ${action.title.toLowerCase()} to check access and see the receipt.`,
      allowed_baseline: "Baseline access is available.",
      allowed_upgraded: "Phone verification unlocked the larger allowance.",
      denied: "Access is not available.",
      exhausted: "The current allowance is exhausted.",
      work_failed_after_allow: "Access was allowed, but the app work did not complete.",
      configuration_error: "AfterAuth could not load a complete configuration.",
    },
    milestones: [],
    reasonCopy: {
      default: "AfterAuth evaluated the latest evidence for this action.",
    },
    developerDetailsDefault: "collapsed",
    displayMode: "full",
    appearanceMode: "system",
  };
}

export function mergedConfigForAction(
  action: ProtectedWorkDefinition,
  loaded: ManagedActivationConfig | null,
): ManagedActivationConfig {
  const fallback = fallbackConfigForAction(action);
  if (!loaded) return fallback;

  return {
    ...fallback,
    ...loaded,
    action: {
      ...fallback.action,
      ...loaded.action,
      protectedActionKey: loaded.action.protectedActionKey ?? action.key,
    },
    allowanceCopy: {
      ...fallback.allowanceCopy,
      ...loaded.allowanceCopy,
    },
    statusCopy: {
      ...fallback.statusCopy,
      ...loaded.statusCopy,
    },
    reasonCopy: {
      ...fallback.reasonCopy,
      ...loaded.reasonCopy,
    },
  };
}

export function milestoneIsComplete(input: {
  milestone: ManagedMilestone;
  githubConnected: boolean;
  phoneVerified: boolean;
}): boolean {
  const { milestone, githubConnected, phoneVerified } = input;
  if (milestone.mapsTo.eventType === "phone_verified") return phoneVerified;
  if (milestone.mapsTo.signal?.phone_verified === true) return phoneVerified;
  if (milestone.mapsTo.signal?.github_connected === true) return githubConnected;
  return false;
}
