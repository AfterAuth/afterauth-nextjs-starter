import type { DecisionResponse } from "@afterauth/sdk";

type RuntimeContext = {
  configurationError?: string;
  policyBinding?: {
    id?: string;
    policyId?: string;
    environment?: string;
  } | null;
  protectedAction?: {
    key?: string;
    displayName?: string;
    completionEventType?: string;
  };
  period?: {
    allowanceAmount?: number | null;
    usedAmount?: number | null;
    reservedAmount?: number | null;
    remainingAmount?: number | null;
    periodKind?: string | null;
    periodKey?: string | null;
    endsAt?: string | null;
  };
  matchedRule?: {
    id?: string;
    ruleKey?: string;
    name?: string;
  } | null;
};

type PolicyContext = {
  matchedRuleKey?: string;
  matchedRuleId?: string;
  matchedConditions?: string[];
  matchedRuleConditions?: {
    hasPriorEvent?: string;
    priorEventCount?: {
      eventType?: string;
      lt?: number;
    };
  };
};

export type DecisionReceipt = {
  id: string;
  requestId: string;
  action: string;
  outcome: string;
  requestedAmount: number;
  approvedAmount: number;
  reasonCodes: string[];
  policyId: string | null;
  policyBindingId: string | null;
  matchedRule: string | null;
  environment: string | null;
  remainingAmount: number | null;
  allowanceAmount: number | null;
  periodKey: string | null;
  matchedConditions: string[];
  milestoneEventType: string | null;
  completionEventType: string | null;
  summary: string;
  raw: unknown;
  configurationError: string | null;
  createdAt: string;
};

export function runtimeContext(decision: DecisionResponse): RuntimeContext {
  const runtime = decision.frozenContext?.runtime;
  return runtime && typeof runtime === "object" && !Array.isArray(runtime)
    ? runtime as RuntimeContext
    : {};
}

export function configurationErrorFor(decision: DecisionResponse): string | null {
  return runtimeContext(decision).configurationError ?? null;
}

export function receiptFromDecision(decision: DecisionResponse): DecisionReceipt {
  const runtime = runtimeContext(decision);
  const policy = policyContext(decision);
  const rule = runtime.matchedRule;
  const milestoneEventType = policy.matchedRuleConditions?.hasPriorEvent ?? null;
  const completionEventType = runtime.protectedAction?.completionEventType ?? policy.matchedRuleConditions?.priorEventCount?.eventType ?? null;
  const allowanceAmount = runtime.period?.allowanceAmount ?? null;
  const remainingAmount = runtime.period?.remainingAmount ?? null;
  const reasonCode = decision.reasonCodes[0] ?? "default_policy";
  return {
    id: decision.id,
    requestId: decision.requestId,
    action: runtime.protectedAction?.key ?? decision.requestType,
    outcome: decision.outcome,
    requestedAmount: decision.requestedAmount,
    approvedAmount: decision.approvedAmount,
    reasonCodes: decision.reasonCodes,
    policyId: decision.policyId,
    policyBindingId: runtime.policyBinding?.id ?? null,
    matchedRule: rule?.name ?? rule?.ruleKey ?? policy.matchedRuleKey ?? rule?.id ?? policy.matchedRuleId ?? null,
    environment: runtime.policyBinding?.environment ?? null,
    remainingAmount,
    allowanceAmount,
    periodKey: runtime.period?.periodKey ?? null,
    matchedConditions: policy.matchedConditions ?? [],
    milestoneEventType,
    completionEventType,
    summary: receiptSummary({
      approvedAmount: decision.approvedAmount,
      allowanceAmount,
      remainingAmount,
      milestoneEventType,
      reasonCode,
    }),
    raw: decision.frozenContext ?? null,
    configurationError: runtime.configurationError ?? null,
    createdAt: decision.createdAt,
  };
}

function policyContext(decision: DecisionResponse): PolicyContext {
  const policy = decision.frozenContext?.policy;
  return policy && typeof policy === "object" && !Array.isArray(policy)
    ? policy as PolicyContext
    : {};
}

function receiptSummary(input: {
  approvedAmount: number;
  allowanceAmount: number | null;
  remainingAmount: number | null;
  milestoneEventType: string | null;
  reasonCode: string;
}): string {
  if (input.approvedAmount <= 0) {
    return `Denied by ${input.reasonCode}.`;
  }

  const allowance = input.allowanceAmount === null ? "the current" : String(input.allowanceAmount);
  const remaining = input.remainingAmount === null ? "unknown remaining" : `${input.remainingAmount} remaining`;

  if (input.milestoneEventType) {
    return `Allowed because AfterAuth found ${input.milestoneEventType}; allowance ${allowance}, ${remaining}.`;
  }

  return `Allowed by baseline rule; allowance ${allowance}, ${remaining}.`;
}
