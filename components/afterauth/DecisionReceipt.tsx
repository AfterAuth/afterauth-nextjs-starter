import type { DecisionReceipt as DecisionReceiptData } from "@/lib/decision";

export function DecisionReceipt({ receipt }: { receipt: DecisionReceiptData | null }) {
  if (!receipt) {
    return (
      <div className="rounded-md border border-[var(--line)] bg-[var(--paper-2)] p-5 text-sm text-[var(--muted)]">
        Receipts appear here after an action asks AfterAuth for a decision.
      </div>
    );
  }

  return (
    <div className="relative rounded-md border border-[var(--line-strong)] bg-[var(--paper-2)] p-5 text-[12px] leading-6 shadow-sm">
      <div className="absolute right-4 top-4 rotate-3 border-2 border-[var(--sage)] px-2 py-1 text-[10px] font-bold uppercase text-[var(--sage)]">
        {receipt.approvedAmount > 0 ? "Allowed" : "Denied"}
      </div>
      <div className="mb-4 border-b border-dashed border-[var(--line-strong)] pb-3 font-mono">
        <div className="font-bold text-[var(--ink)]">{shortId(receipt.id)}</div>
        <div className="text-[var(--muted)]">{new Date(receipt.createdAt).toLocaleString()}</div>
      </div>
      <p className="mb-4 rounded bg-[var(--paper)] p-3 text-sm leading-6 text-[var(--ink)]">{receipt.summary}</p>
      <div className="font-mono">
        <ReceiptRow label="workspace" value="FounderOS Research" />
        <ReceiptRow label="action" value={receipt.action} />
        <ReceiptRow label="environment" value={receipt.environment ?? "unknown"} />
        <ReceiptRow label="requested" value={String(receipt.requestedAmount)} />
        <ReceiptRow label="approved" value={String(receipt.approvedAmount)} strong={receipt.approvedAmount > 0} />
        <ReceiptRow label="allowance" value={receipt.allowanceAmount === null ? "unknown" : String(receipt.allowanceAmount)} />
        <ReceiptRow label="remaining" value={receipt.remainingAmount === null ? "unknown" : String(receipt.remainingAmount)} />
        <ReceiptRow label="event" value={receipt.milestoneEventType ?? "none"} />
        <ReceiptRow label="completion" value={receipt.completionEventType ?? "none"} />
        <ReceiptRow label="binding" value={receipt.policyBindingId ?? "none"} />
        <ReceiptRow label="rule" value={receipt.matchedRule ?? "none"} />
        <ReceiptRow label="reason" value={receipt.reasonCodes[0] ?? "none"} />
        {receipt.configurationError ? <ReceiptRow label="setup" value={receipt.configurationError} /> : null}
      </div>
      <details className="mt-4 border-t border-dashed border-[var(--line)] pt-3 font-mono text-[11px] text-[var(--muted)]">
        <summary className="cursor-pointer text-[var(--ink)]">Raw frozen context</summary>
        <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words">{JSON.stringify(receipt.raw, null, 2)}</pre>
      </details>
    </div>
  );
}

function ReceiptRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex gap-4 border-b border-dotted border-[var(--line)] py-1 last:border-0">
      <span className="w-28 shrink-0 text-[var(--muted)]">{label}</span>
      <span className={`min-w-0 flex-1 break-words text-right ${strong ? "font-bold text-[var(--blue)]" : "text-[var(--ink)]"}`}>{value}</span>
    </div>
  );
}

function shortId(id: string): string {
  return `dec_${id.replace(/-/g, "").slice(0, 10)}`;
}
