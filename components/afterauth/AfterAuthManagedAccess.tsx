"use client";

import type { ManagedActivationConfig, ManagedMilestone } from "@/lib/activation-config";
import type { DecisionReceipt } from "@/lib/decision";

export function AfterAuthManagedAccess({
  config,
  receipt,
  completedMilestoneIds,
  pending,
  onMilestone,
}: {
  config: ManagedActivationConfig;
  receipt: DecisionReceipt | null;
  completedMilestoneIds: Set<string>;
  pending: boolean;
  onMilestone: (milestone: ManagedMilestone) => void;
}) {
  const status = statusCopy(config, receipt);

  return (
    <section className="rounded-md border border-[var(--line)] bg-[var(--paper)] p-5">
      <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--blue)]">Managed access</div>
      <div className="mt-3 text-sm font-semibold text-[var(--ink)]">{config.action.label}</div>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{status}</p>
      {receipt?.allowanceAmount ? (
        <div className="mt-3 rounded bg-[var(--paper-2)] px-3 py-2 text-sm text-[var(--ink)]">
          {formatAllowance(config, receipt)}
        </div>
      ) : null}
      {config.milestones.length ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {config.milestones.map((milestone) => {
            const complete = completedMilestoneIds.has(milestone.id);
            return (
              <button
                key={milestone.id}
                className={`rounded border px-4 py-3 text-left text-sm font-semibold ${complete ? "border-[var(--sage)] bg-[var(--sage-2)] text-[var(--sage)]" : "border-[var(--line)] bg-[var(--paper-2)] text-[var(--ink)]"}`}
                disabled={pending || complete}
                onClick={() => onMilestone(milestone)}
              >
                <span className="block">{milestone.label}</span>
                <span className="mt-1 block text-xs font-normal leading-5 text-[var(--muted)]">
                  {complete
                    ? milestone.stateCopy?.completed ?? "Evidence recorded for future decisions."
                    : milestone.stateCopy?.available ?? milestone.description}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

function statusCopy(config: ManagedActivationConfig, receipt: DecisionReceipt | null): string {
  if (!receipt) return config.statusCopy.no_receipt ?? `Run ${config.action.primaryVerb.toLowerCase()} to check access and see the receipt.`;
  if (receipt.configurationError) return config.statusCopy.configuration_error ?? receipt.configurationError;
  if (receipt.approvedAmount <= 0) return config.statusCopy.denied ?? "Access is not available.";
  if (receipt.milestoneEventType) return config.statusCopy.allowed_upgraded ?? "Upgraded access is available.";
  return config.statusCopy.allowed_baseline ?? "Baseline access is available.";
}

function formatAllowance(config: ManagedActivationConfig, receipt: DecisionReceipt): string {
  const allowance = receipt.allowanceAmount ?? 0;
  const remaining = receipt.remainingAmount ?? 0;
  return config.allowanceCopy.remainingTemplate
    .replace("{remaining}", String(remaining))
    .replace("{allowance}", String(allowance))
    .replace("{unitPlural}", config.action.unitPlural)
    .replace("{periodLabel}", receipt.periodKey ? `in ${receipt.periodKey}` : "this period");
}
