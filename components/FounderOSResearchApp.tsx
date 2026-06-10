"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import { ActionCard } from "@/components/ActionCard";
import { AfterAuthManagedAccess } from "@/components/afterauth/AfterAuthManagedAccess";
import { DecisionReceipt } from "@/components/afterauth/DecisionReceipt";
import { SetupChecklist } from "@/components/afterauth/SetupChecklist";
import { ChallengeCard } from "@/components/ChallengeCard";
import type { ProtectedWorkDefinition } from "@/lib/afterauth/protected-work";
import { PROTECTED_WORK, RESEARCH_ANNOTATION_API } from "@/lib/afterauth/protected-work";
import type { ConfigLoadResult, ManagedActivationConfig, ManagedMilestone } from "@/lib/activation-config";
import { mergedConfigForAction, milestoneIsComplete } from "@/lib/activation-config";
import type { ChallengeView } from "@/lib/challenge";
import type { DecisionReceipt as DecisionReceiptData } from "@/lib/decision";
import { buildDashboardSetupUrl, localDashboardGuidance, resolveDashboardOrigin } from "@/lib/dashboard-origin";
import { buildSetupStatus, type SetupStatus } from "@/lib/setup-status";


type ApiResult = {
  ok: boolean;
  error?: string;
  setup?: string;
  detail?: string;
  result?: {
    summary: string;
    artifacts: string[];
    generatedAt: string;
  };
  receipt?: DecisionReceiptData;
  challenge?: ChallengeView;
};

export function FounderOSResearchApp() {
  const [receipt, setReceipt] = useState<DecisionReceiptData | null>(null);
  const [result, setResult] = useState<ApiResult["result"] | null>(null);
  const [message, setMessage] = useState<string>("Run a protected action to create the first receipt.");
  const [pending, setPending] = useState<string | null>(null);
  const [githubConnectedOverride, setGithubConnectedOverride] = useState(false);
  const [phoneVerifiedOverride, setPhoneVerifiedOverride] = useState(false);
  const [activationConfig, setActivationConfig] = useState<ManagedActivationConfig | null>(null);
  const [configResult, setConfigResult] = useState<ConfigLoadResult | null>(null);
  const [configMessage, setConfigMessage] = useState("Loading managed access config...");
  const [challenge, setChallenge] = useState<ChallengeView | null>(null);
  const [challengePending, setChallengePending] = useState(false);
  const [serverSetupStatus, setServerSetupStatus] = useState<SetupStatus | null>(null);

  const refreshSetupStatus = useCallback(async () => {
    const response = await fetch("/api/setup-status?action=research_annotation_api&environment=test");
    const body = await response.json() as { ok: boolean; setupStatus?: SetupStatus };
    if (body.setupStatus) setServerSetupStatus(body.setupStatus);
  }, []);

  useEffect(() => {
    fetch("/api/afterauth-config?action=research_annotation_api&environment=test")
      .then((response) => response.json() as Promise<ConfigLoadResult>)
      .then((body) => {
        setConfigResult(body);
        if (body.ok) {
          setActivationConfig(body.activationConfig);
          setConfigMessage("Managed access config loaded from AfterAuth.");
        } else {
          setConfigMessage(body.message);
        }
      })
      .catch((error: unknown) => {
        setConfigMessage(error instanceof Error ? error.message : "Managed access config failed to load.");
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/setup-status?action=research_annotation_api&environment=test")
      .then((response) => response.json() as Promise<{ ok: boolean; setupStatus?: SetupStatus }>)
      .then((body) => {
        if (!cancelled && body.setupStatus) setServerSetupStatus(body.setupStatus);
      })
      .catch(() => {
        if (!cancelled) setServerSetupStatus(null);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    fetch("/api/challenge")
      .then((response) => response.json() as Promise<{ ok: boolean; challenge?: ChallengeView }>)
      .then((body) => {
        if (body.challenge) setChallenge(body.challenge);
      })
      .catch(() => {
        setChallenge(null);
      });
  }, []);

  const annotationConfig = useMemo(
    () => mergedConfigForAction(RESEARCH_ANNOTATION_API, activationConfig),
    [activationConfig],
  );
  const guidedSetupHref = useClientSnapshot(dashboardSetupHref, DASHBOARD_SETUP_FALLBACK_HREF);
  const [originWarning, setOriginWarning] = useState<string | null>(null);

  useEffect(() => {
    const resolution = resolveDashboardOrigin(process.env.NEXT_PUBLIC_AFTERAUTH_DASHBOARD_URL);
    if (!resolution.explicit) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    fetch(resolution.origin, { mode: "no-cors", signal: controller.signal })
      .then(() => setOriginWarning(null))
      .catch(() => setOriginWarning(localDashboardGuidance(resolution.origin)))
      .finally(() => window.clearTimeout(timer));
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);
  const githubConnectedFromCookie = useClientSnapshot(() => cookieIsSet("founderos_github_connected"), false);
  const phoneVerifiedFromCookie = useClientSnapshot(() => cookieIsSet("founderos_phone_verified"), false);
  const githubConnected = githubConnectedOverride || githubConnectedFromCookie;
  const phoneVerified = phoneVerifiedOverride || phoneVerifiedFromCookie;

  const completedMilestoneIds = useMemo(() => new Set(
    annotationConfig.milestones
      .filter((milestone) => milestoneIsComplete({ milestone, githubConnected, phoneVerified }))
      .map((milestone) => milestone.id),
  ), [annotationConfig, githubConnected, phoneVerified]);

  const setupStatus = useMemo(() => {
    if (!serverSetupStatus || !configResult) return null;
    return buildSetupStatus({
      envPresent: serverSetupStatus.envPresent,
      configResult,
      storedProof: serverSetupStatus.proof,
      historicalProof: serverSetupStatus.historicalProof,
      receipt,
    });
  }, [configResult, receipt, serverSetupStatus]);
  const focusedSetup = setupStatus && !["ready_for_proof", "decision_only", "complete"].includes(setupStatus.state);
  const primaryProofAction = useMemo(
    () => PROTECTED_WORK.find((action) => action.key === "research_annotation_api") ?? PROTECTED_WORK[0],
    [],
  );

  async function runAction(action: ProtectedWorkDefinition) {
    setPending(action.key);
    setMessage("Asking AfterAuth before running mock work...");
    setResult(null);
    try {
      const response = await fetch(action.key === "research_llm_run" ? "/api/research-llm" : "/api/annotation", {
        method: "POST",
      });
      const body = await response.json() as ApiResult;
      if (body.receipt) setReceipt(body.receipt);
      if (body.challenge) setChallenge(body.challenge);
      if (body.ok && body.result) {
        setResult(body.result);
        setMessage("Allowed. Mock work ran and completion was reported.");
      } else {
        setMessage(body.setup ?? body.error ?? body.detail ?? "AfterAuth did not allow the action.");
      }
      refreshSetupStatus().catch(() => undefined);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed.");
    } finally {
      setPending(null);
    }
  }

  async function startChallenge() {
    setChallengePending(true);
    try {
      const response = await fetch("/api/challenge", { method: "POST" });
      const body = await response.json() as { ok: boolean; challenge?: ChallengeView };
      if (body.challenge) setChallenge(body.challenge);
      setMessage("Challenge timer started locally. Now trigger a protected action and prove it with a receipt.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Challenge could not start.");
    } finally {
      setChallengePending(false);
    }
  }

  async function addChallengeTime() {
    setChallengePending(true);
    try {
      const response = await fetch("/api/challenge", { method: "PATCH" });
      const body = await response.json() as { ok: boolean; challenge?: ChallengeView };
      if (body.challenge) setChallenge(body.challenge);
      setMessage("Added one minute. The clock remains emotionally invested.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Challenge time could not be added.");
    } finally {
      setChallengePending(false);
    }
  }

  async function undoChallengeTime() {
    setChallengePending(true);
    try {
      const response = await fetch("/api/challenge", { method: "DELETE" });
      const body = await response.json() as { ok: boolean; challenge?: ChallengeView };
      if (body.challenge) setChallenge(body.challenge);
      setMessage("Removed one added minute. No time travel beyond the deadline.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Challenge time could not be undone.");
    } finally {
      setChallengePending(false);
    }
  }

  async function setTrust(kind: "github" | "phone") {
    setPending(kind);
    try {
      const response = await fetch(`/api/trust/${kind}`, { method: "POST" });
      const body = await response.json() as { error?: string; detail?: string };
      if (!response.ok) throw new Error(body.error ?? body.detail ?? "Trust motion failed.");
      if (kind === "github") setGithubConnectedOverride(true);
      if (kind === "phone") setPhoneVerifiedOverride(true);
      setMessage(kind === "github"
        ? "GitHub signal is on. The one-time credit grant is an operator/dashboard step, not faked in this starter."
        : "phone_verified was persisted in AfterAuth. Run annotation again to exercise the event-backed 500/week rule.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Trust motion failed.");
    } finally {
      setPending(null);
    }
  }

  function completeMilestone(milestone: ManagedMilestone) {
    if (milestone.mapsTo.eventType === "phone_verified" || milestone.mapsTo.signal?.phone_verified === true) {
      void setTrust("phone");
      return;
    }

    if (milestone.mapsTo.signal?.github_connected === true) {
      void setTrust("github");
      return;
    }

    setMessage("This starter only wires the phone and GitHub mock milestones.");
  }

  if (!setupStatus) {
    return <SetupLoadingScreen guidedSetupHref={guidedSetupHref} />;
  }

  if (focusedSetup) {
    return (
      <FirstRunSetupScreen
        status={setupStatus}
        guidedSetupHref={guidedSetupHref}
        configMessage={configMessage}
        originWarning={originWarning}
      />
    );
  }

  if (setupStatus?.state === "ready_for_proof" || setupStatus?.state === "decision_only") {
    return (
      <ProofRunScreen
        status={setupStatus}
        guidedSetupHref={guidedSetupHref}
        action={primaryProofAction}
        pending={pending === primaryProofAction.key}
        message={message}
        configMessage={configMessage}
        result={result}
        onRun={() => runAction(primaryProofAction)}
      />
    );
  }

  return (
    <main className="mx-auto grid min-h-screen w-full max-w-7xl gap-6 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_390px] lg:px-8">
      <div className="sticky top-[49px] z-20 -mx-4 -mt-5 px-4 pt-3 lg:hidden">
        <ChallengeCard
          challenge={challenge}
          onStart={startChallenge}
          onAddTime={addChallengeTime}
          onUndoTime={undoChallengeTime}
          pending={challengePending}
          variant="wedge"
        />
      </div>
      <section className="space-y-6">
        {setupStatus?.state === "complete" ? (
          <ReadyConfirmation status={setupStatus} />
        ) : (
          <ReadyForProofBanner status={setupStatus} guidedSetupHref={guidedSetupHref} />
        )}
        <AfterAuthManagedAccess
          config={annotationConfig}
          receipt={receipt?.action === "research_annotation_api" ? receipt : null}
          completedMilestoneIds={completedMilestoneIds}
          pending={Boolean(pending)}
          onMilestone={completeMilestone}
        />

        <div className="grid gap-4 xl:grid-cols-2">
          {PROTECTED_WORK.map((action) => (
            <ActionCard
              key={action.key}
              action={action}
              config={action.key === "research_annotation_api" ? annotationConfig : null}
              pending={pending === action.key}
              onRun={runAction}
            />
          ))}
        </div>

        <LatestResult message={message} configMessage={configMessage} result={result} />
      </section>

      <aside className="space-y-6 lg:sticky lg:top-5 lg:self-start">
        <div className="hidden lg:block">
          <ChallengeCard
            challenge={challenge}
            onStart={startChallenge}
            onAddTime={addChallengeTime}
            onUndoTime={undoChallengeTime}
            pending={challengePending}
          />
        </div>
        <SetupChecklist status={setupStatus} />
        <DecisionReceipt receipt={receipt} />
      </aside>
    </main>
  );
}

const DEFAULT_MESSAGE = "Run a protected action to create the first receipt.";
const DASHBOARD_SETUP_FALLBACK_HREF = "https://dashboard.afterauth.com/activation/connect-starter";
const emptySubscribe = () => () => undefined;

function useClientSnapshot<T>(getClientSnapshot: () => T, serverSnapshot: T): T {
  return useSyncExternalStore(emptySubscribe, getClientSnapshot, () => serverSnapshot);
}

function SetupLoadingScreen({ guidedSetupHref }: { guidedSetupHref: string }) {
  return (
    <FocusedSetupSurface
      status={null}
      guidedSetupHref={guidedSetupHref}
      configMessage="Checking dashboard config, server env, and receipt proof."
    />
  );
}

function FirstRunSetupScreen({
  status,
  guidedSetupHref,
  configMessage,
  originWarning,
}: {
  status: SetupStatus;
  guidedSetupHref: string;
  configMessage: string;
  originWarning?: string | null;
}) {
  return (
    <FocusedSetupSurface status={status} guidedSetupHref={guidedSetupHref} configMessage={configMessage} originWarning={originWarning} />
  );
}

function FocusedSetupSurface({
  status,
  guidedSetupHref,
  configMessage,
  originWarning,
}: {
  status: SetupStatus | null;
  guidedSetupHref: string;
  configMessage: string;
  originWarning?: string | null;
}) {
  const steps = setupWidgetSteps(status);
  const nextAction = status?.nextAction.label ?? "Open dashboard setup";
  const summary = status ? setupWidgetSummary(status) : "Checking the local starter setup.";
  const notice = setupWidgetNotice(status, configMessage);

  return (
    <main className="relative min-h-screen overflow-hidden bg-[var(--paper-2)]">
      <FutureWorkspaceBackdrop />
      <div className="absolute inset-0 bg-[rgba(250,248,242,0.58)] backdrop-blur-[1.5px]" />
      <section className="relative z-10 flex min-h-screen w-full items-end justify-center px-4 py-5 sm:justify-end sm:px-6 lg:px-8">
        <div className="w-full max-w-[390px] rounded-lg border border-white/10 bg-[#0d1224] p-4 text-white shadow-[0_28px_90px_rgba(10,18,45,0.46),0_0_0_1px_rgba(255,255,255,0.04)_inset]">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-[#4867ff] text-[13px] font-bold text-white shadow-[0_0_24px_rgba(72,103,255,0.35)]">A</span>
              <h1 className="text-[15px] font-semibold leading-5">Configure AfterAuth</h1>
            </div>
          </div>

          <p className="mt-3 text-[13px] leading-5 text-white/78">{summary}</p>

          {notice ? <SetupWidgetNotice notice={notice} /> : null}

          <ol className="mt-4 border-y border-white/10">
            {steps.map((step) => (
              <SetupWidgetStep key={step.label} step={step} />
            ))}
          </ol>

          {status?.historicalProof ? (
            <p className="mt-3 text-[11px] leading-5 text-white/45">{historicalProofNote(status.historicalProof)}</p>
          ) : null}

          {originWarning ? (
            <p className="mt-3 rounded-sm border border-amber-400/40 bg-amber-400/10 px-2 py-1.5 text-[11px] leading-5 text-amber-200">{originWarning}</p>
          ) : null}

          <a
            href={guidedSetupHref}
            className="mt-4 flex min-h-10 w-full items-center justify-center rounded-md bg-[#4d6bff] px-3 text-center text-[13px] font-bold text-white no-underline shadow-[0_10px_24px_rgba(77,107,255,0.32)] hover:bg-[#6780ff]"
          >
            {nextAction}
          </a>

          {!notice ? <p className="mt-3 text-[11px] leading-5 text-white/58">{configMessage}</p> : null}
        </div>
      </section>
    </main>
  );
}

function ReadyForProofBanner({
  status,
  guidedSetupHref,
}: {
  status: SetupStatus | null;
  guidedSetupHref: string;
}) {
  if (!status || status.state !== "ready_for_proof") return null;
  return (
    <section className="rounded-md border border-[var(--sage)] bg-[var(--sage-2)] p-5">
      <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--sage)]">Ready for proof</div>
      <h1 className="mt-2 text-[24px] font-semibold leading-tight text-[var(--ink)]">Run one FounderOS sample action</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">{status.summary}</p>
      {status.historicalProof ? (
        <p className="mt-2 max-w-2xl text-[12px] leading-5 text-[var(--muted)]">{historicalProofNote(status.historicalProof)}</p>
      ) : null}
      <a href={guidedSetupHref} className="mt-4 inline-flex min-h-9 items-center rounded-sm border border-[var(--line-strong)] bg-[var(--paper)] px-3 text-[13px] font-semibold text-[var(--ink)] no-underline">
        Reopen dashboard setup
      </a>
    </section>
  );
}

function historicalProofNote(proof: NonNullable<SetupStatus["historicalProof"]>): string {
  const when = new Date(proof.completedAt);
  const datePart = Number.isNaN(when.getTime())
    ? ""
    : `, ${when.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  return `Found proof from a previous key (receipt ${proof.receiptId}${datePart}). Run a fresh action to verify this key.`;
}

type SetupWidgetStepView = {
  label: string;
  detail: string;
  state: SetupStatus["steps"]["dashboard"]["state"];
};

function setupWidgetSteps(status: SetupStatus | null): SetupWidgetStepView[] {
  if (!status) {
    return [
      { label: "Dashboard config", detail: "Checking", state: "unknown" },
      { label: "Server env", detail: "Checking", state: "unknown" },
      { label: "First receipt", detail: "Waiting", state: "unknown" },
    ];
  }

  return [
    { label: "Dashboard config", detail: setupWidgetStepStatus(status.steps.dashboard.state), state: status.steps.dashboard.state },
    { label: "Server env", detail: setupWidgetStepStatus(status.steps.env.state), state: status.steps.env.state },
    { label: "First receipt", detail: status.steps.proof.state === "done" ? "Ready" : "Waiting", state: status.steps.proof.state },
  ];
}

function setupWidgetSummary(status: SetupStatus): string {
  if (status.steps.env.state !== "done") return "Paste the server-only env handoff, then restart the starter.";
  if (status.steps.dashboard.state !== "done") return "Connect dashboard config before running the sample app.";
  if (status.steps.proof.state !== "done") return "Run one protected action to create receipt proof.";
  return "Setup is complete. Your starter can run protected work.";
}

type SetupWidgetNoticeView = {
  title: string;
  body: ReactNode;
};

function setupWidgetNotice(status: SetupStatus | null, configMessage: string): SetupWidgetNoticeView | null {
  const message = status?.steps.env.detail ?? configMessage;
  if (!message.includes("Rename env.local to .env.local")) return null;

  return {
    title: "Rename the env file",
    body: (
      <>
        <code className="rounded bg-white/10 px-1 py-0.5 text-white">env.local</code>
        {" is missing the leading dot. Rename it to "}
        <code className="rounded bg-white/10 px-1 py-0.5 text-white">.env.local</code>
        {", then restart the starter."}
      </>
    ),
  };
}

function setupWidgetStepStatus(state: SetupWidgetStepView["state"]): string {
  if (state === "done") return "Ready";
  if (state === "blocked" || state === "error") return "Needs attention";
  if (state === "pending") return "Waiting";
  return "Checking";
}

function SetupWidgetStep({ step }: { step: SetupWidgetStepView }) {
  return (
    <li className="grid grid-cols-[18px_1fr_auto] items-center gap-3 border-b border-white/10 py-3 last:border-b-0">
      <span aria-hidden="true" className={`inline-flex size-3 rounded-full ${setupWidgetStepClass(step.state)}`} />
      <strong className="text-[13px] leading-5 text-white">{step.label}</strong>
      <span className="text-right text-[12px] leading-5 text-white/58">{step.detail}</span>
    </li>
  );
}

function SetupWidgetNotice({ notice }: { notice: SetupWidgetNoticeView }) {
  return (
    <div className="mt-3 rounded-md border border-[#6680ff]/45 bg-[#121a38] p-3 shadow-[0_0_0_1px_rgba(255,255,255,0.03)_inset]" role="status">
      <div className="text-[12px] font-bold leading-5 text-white">{notice.title}</div>
      <p className="mt-1 text-[12px] leading-5 text-white/76">{notice.body}</p>
    </div>
  );
}

function setupWidgetStepClass(state: SetupWidgetStepView["state"]): string {
  if (state === "done") return "bg-[#6f86ff]";
  if (state === "blocked" || state === "error") return "bg-white/75";
  if (state === "pending") return "bg-white/28";
  return "bg-white/18";
}

function FutureWorkspaceBackdrop() {
  return (
    <div aria-hidden="true" className="absolute inset-0 mx-auto w-full max-w-7xl px-4 py-10 opacity-70 sm:px-6 lg:px-8">
      <div className="grid min-h-[calc(100vh-5rem)] gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="space-y-5">
          <div className="rounded-md border border-[var(--line)] bg-[var(--paper)] p-5">
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--blue)]">Managed access</div>
            <h2 className="mt-4 text-lg font-semibold text-[var(--ink)]">Classify research snippets</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">Run one sample protected action and create receipt proof.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-md border border-[var(--line)] bg-[var(--paper)] p-4">
              <div className="h-3 w-32 rounded bg-[var(--line)]" />
              <div className="mt-5 h-4 w-52 rounded bg-[var(--line-strong)]" />
              <div className="mt-6 h-11 rounded bg-[var(--ink)]" />
            </div>
            <div className="rounded-md border border-[var(--line)] bg-[var(--paper)] p-4">
              <div className="h-3 w-40 rounded bg-[var(--line)]" />
              <div className="mt-5 h-4 w-48 rounded bg-[var(--line-strong)]" />
              <div className="mt-6 h-11 rounded bg-[var(--ink)]" />
            </div>
          </div>
          <div className="rounded-md border border-[var(--line)] bg-[var(--paper)] p-5">
            <div className="h-3 w-28 rounded bg-[var(--line)]" />
            <div className="mt-5 h-4 w-64 rounded bg-[var(--line-strong)]" />
          </div>
        </section>
        <aside className="hidden space-y-5 lg:block">
          <div className="rounded-md border border-[var(--gold)] bg-[color-mix(in_srgb,var(--gold)_26%,var(--paper))] p-5">
            <div className="h-4 w-40 rounded bg-[var(--gold)]" />
            <div className="mt-8 h-24 rounded bg-[rgba(15,28,23,0.16)]" />
          </div>
          <div className="rounded-md border border-[var(--line)] bg-[var(--paper)] p-5">
            <div className="h-3 w-32 rounded bg-[var(--line)]" />
            <div className="mt-5 space-y-3">
              <div className="h-4 rounded bg-[var(--line)]" />
              <div className="h-4 rounded bg-[var(--line)]" />
              <div className="h-4 w-2/3 rounded bg-[var(--line)]" />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function ProofRunScreen({
  status,
  guidedSetupHref,
  action,
  pending,
  message,
  configMessage,
  result,
  onRun,
}: {
  status: SetupStatus;
  guidedSetupHref: string;
  action: ProtectedWorkDefinition;
  pending: boolean;
  message: string;
  configMessage: string;
  result: ApiResult["result"] | null;
  onRun: () => void;
}) {
  const decisionOnly = status.state === "decision_only";

  return (
    <main className="mx-auto grid min-h-screen w-full max-w-5xl content-center gap-5 px-4 py-10 sm:px-6 lg:px-8">
      <section className={`rounded-md border p-5 sm:p-7 ${decisionOnly ? "border-[var(--blue)] bg-[var(--blue-2)]" : "border-[var(--sage)] bg-[var(--sage-2)]"}`}>
        <div className={`font-mono text-[10px] font-bold uppercase tracking-[0.12em] ${decisionOnly ? "text-[var(--blue)]" : "text-[var(--sage)]"}`}>
          {decisionOnly ? "Decision received" : "Ready for proof"}
        </div>
        <h1 className="mt-2 max-w-3xl text-[30px] font-semibold leading-tight text-[var(--ink)]">
          {decisionOnly ? "Finish the completion proof" : "Run one FounderOS sample action"}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-[var(--muted)]">{status.summary}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onRun}
            disabled={pending}
            className="inline-flex min-h-10 items-center justify-center rounded-sm bg-[var(--ink)] px-4 text-[13px] font-semibold text-[var(--paper)]"
          >
            {pending ? "Running..." : action.title}
          </button>
          <a href={guidedSetupHref} className="inline-flex min-h-10 items-center justify-center rounded-sm border border-[var(--line-strong)] bg-[var(--paper)] px-4 text-[13px] font-semibold text-[var(--ink)] no-underline">
            Reopen dashboard setup
          </a>
        </div>
      </section>

      <section className="rounded-md border border-[var(--line)] bg-[var(--paper)] p-5">
        <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--blue)]">What happens now</div>
        <ol className="mt-4 grid gap-3 text-sm leading-6 text-[var(--muted)]">
          <li><strong className="text-[var(--ink)]">1. Ask AfterAuth for a decision.</strong> The starter calls `evaluateAction` from the server.</li>
          <li><strong className="text-[var(--ink)]">2. Run the sample work.</strong> This app performs the protected mock action only if allowed.</li>
          <li><strong className="text-[var(--ink)]">3. Report completion.</strong> The starter sends completion evidence so the dashboard can mark proof complete.</li>
        </ol>
        <LatestResult message={message} configMessage={configMessage} result={result} />
      </section>
    </main>
  );
}

function ReadyConfirmation({ status }: { status: SetupStatus }) {
  return (
    <section className="rounded-md border border-[var(--sage)] bg-[var(--sage-2)] p-5">
      <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--sage)]">Your app is ready</div>
      <h1 className="mt-2 text-[24px] font-semibold leading-tight text-[var(--ink)]">FounderOS starter is connected</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">{status.summary}</p>
    </section>
  );
}

function dashboardSetupHref(): string {
  if (typeof window === "undefined") return DASHBOARD_SETUP_FALLBACK_HREF;
  const resolution = resolveDashboardOrigin(process.env.NEXT_PUBLIC_AFTERAUTH_DASHBOARD_URL);
  return buildDashboardSetupUrl({
    dashboardOrigin: resolution.origin,
    starterOrigin: window.location.origin,
    returnTo: window.location.href,
  });
}

function LatestResult({
  message,
  configMessage,
  result,
}: {
  message: string;
  configMessage: string;
  result: ApiResult["result"] | null;
}) {
  const isSetupError = !result && message !== DEFAULT_MESSAGE && message !== "Asking AfterAuth before running mock work...";
  const configIsError = configMessage !== "Managed access config loaded from AfterAuth." && configMessage !== "Loading managed access config...";

  return (
    <section className={`rounded-md border p-5 ${isSetupError ? "border-[var(--rust)] bg-[color-mix(in_srgb,var(--rust)_6%,var(--paper))]" : "border-[var(--line)] bg-[var(--paper)]"}`}>
      <div className={`text-[11px] font-bold uppercase tracking-[0.12em] ${isSetupError ? "text-[var(--rust)]" : "text-[var(--blue)]"}`}>
        {isSetupError ? "⛔️ Setup required" : "Latest result"}
      </div>
      <p className={`mt-3 text-sm leading-6 ${isSetupError ? "font-semibold text-[var(--rust)]" : "text-[var(--muted)]"}`}>{message}</p>
      <p className={`mt-2 text-xs leading-5 ${configIsError ? "text-[var(--rust)]" : "text-[var(--muted)]"}`}>{configMessage}</p>
      {result ? (
        <div className="mt-4 rounded bg-[var(--blue-2)] p-4 text-sm text-[var(--ink)]">
          <div className="font-semibold">{result.summary}</div>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {result.artifacts.map((artifact) => <li key={artifact}>{artifact}</li>)}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function cookieIsSet(name: string): boolean {
  return typeof document !== "undefined" && document.cookie.includes(`${name}=true`);
}
