import type { SetupStatus } from "@/lib/setup-status";

export function SetupChecklist({ status }: { status: SetupStatus | null }) {
  const dashboard = status?.steps.dashboard ?? unknownStep("Dashboard config", "Waiting for setup status...");
  const env = status?.steps.env ?? unknownStep("Server env", "Waiting for setup status...");
  const proof = status?.steps.proof ?? unknownStep("Receipt proof", "Waiting for setup status...");

  return (
    <section className="rounded-md border border-[var(--line)] bg-[var(--paper)] p-5" aria-labelledby="setup-status-heading">
      <div id="setup-status-heading" className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--rust)]">
        Live setup status
      </div>
      <p className="mt-3 text-sm leading-6 text-[var(--muted)]" aria-live="polite">
        {status?.summary ?? "Checking dashboard config, server env, and receipt proof."}
      </p>
      <ol className="mt-4 space-y-3 text-sm leading-6 text-[var(--muted)]">
        <SetupStep index={1} step={dashboard} />
        <SetupStep index={2} step={env} />
        <SetupStep index={3} step={proof} />
      </ol>
      {status?.proof ? (
        <div className="mt-4 rounded border border-[var(--line)] bg-[var(--paper-2)] p-3 font-mono text-[11px] leading-5 text-[var(--muted)]">
          Latest non-secret proof: {status.proof.action} / {status.proof.receiptId} / {status.proof.completionEventType}
        </div>
      ) : null}
      {status?.nextAction ? (
        <div className="mt-4 rounded border border-[var(--blue)] bg-[var(--blue-2)] p-3 text-[12px] leading-5 text-[var(--ink)]">
          <strong>{status.nextAction.label}</strong>
          <span className="mt-1 block text-[var(--muted)]">{status.nextAction.detail}</span>
        </div>
      ) : null}
    </section>
  );
}

function SetupStep({ index, step }: { index: number; step: SetupStatus["steps"]["dashboard"] }) {
  const isError = step.state === "blocked" || step.state === "error";
  return (
    <li className="grid grid-cols-[auto_1fr] gap-3">
      <span className={`mt-0.5 inline-flex size-6 items-center justify-center rounded-full text-[11px] font-bold ${stateClass(step.state)}`}>
        {step.state === "done" ? "OK" : isError ? "⛔️" : index}
      </span>
      <span>
        <strong className={`block ${isError ? "text-[var(--rust)]" : "text-[var(--ink)]"}`}>{step.label}</strong>
        <span className={isError ? "text-[var(--rust)]" : ""}>{step.detail}</span>
      </span>
    </li>
  );
}

function unknownStep(label: string, detail: string): SetupStatus["steps"]["dashboard"] {
  return { state: "unknown", label, detail };
}

function stateClass(state: SetupStatus["steps"]["dashboard"]["state"]): string {
  if (state === "done") return "bg-[var(--sage)] text-white";
  if (state === "error") return "bg-[var(--rust)] text-white";
  if (state === "blocked") return "bg-[var(--paper-2)] text-[var(--rust)] ring-1 ring-[var(--rust)]";
  if (state === "pending") return "bg-[var(--blue-2)] text-[var(--blue)]";
  return "bg-[var(--paper-2)] text-[var(--muted)] ring-1 ring-[var(--line)]";
}
