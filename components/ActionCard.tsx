"use client";

import type { ProtectedWorkDefinition } from "@/lib/afterauth/protected-work";
import type { ManagedActivationConfig } from "@/lib/activation-config";

export function ActionCard({
  action,
  config,
  pending,
  onRun,
}: {
  action: ProtectedWorkDefinition;
  config: ManagedActivationConfig | null;
  pending: boolean;
  onRun: (action: ProtectedWorkDefinition) => void;
}) {
  const title = config?.action.label ?? action.title;
  const unit = config?.action.unitSingular ?? action.unit;
  const primaryVerb = config?.action.primaryVerb ?? "Run protected action";

  return (
    <article className="flex flex-col rounded-md border border-[var(--line)] bg-[var(--paper)] p-4">
      <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--gold)]">{action.key}</div>
      <h2 className="mt-1 text-sm font-semibold text-[var(--ink)]">{title}</h2>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
        <Fact label="Baseline" value={action.baseline} />
        <Fact label="Requested" value={`${action.requestedAmount} ${unit}`} />
        <Fact label="Completion" value={action.completionEventType} />
        <Fact label="Trust" value={action.trustUpgrade} />
      </dl>
      <button
        className="mt-3 w-full rounded bg-[var(--ink)] px-3 py-2 text-[13px] font-semibold text-[var(--paper)] disabled:opacity-50"
        disabled={pending}
        onClick={() => onRun(action)}
      >
        {pending ? "Checking AfterAuth..." : primaryVerb}
      </button>
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="py-0.5">
      <dt className="text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">{label}</dt>
      <dd className="text-[11px] leading-4 text-[var(--ink)]">{value}</dd>
    </div>
  );
}
