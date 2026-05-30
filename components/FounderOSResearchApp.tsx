"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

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
  const [githubConnected, setGithubConnected] = useState(() => cookieIsSet("founderos_github_connected"));
  const [phoneVerified, setPhoneVerified] = useState(() => cookieIsSet("founderos_phone_verified"));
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

  const completedMilestoneIds = useMemo(() => new Set(
    annotationConfig.milestones
      .filter((milestone) => milestoneIsComplete({ milestone, githubConnected, phoneVerified }))
      .map((milestone) => milestone.id),
  ), [annotationConfig, githubConnected, phoneVerified]);

  const setupStatus = useMemo(() => {
    if (!serverSetupStatus || !configResult) return serverSetupStatus;
    return buildSetupStatus({
      envPresent: serverSetupStatus.envPresent,
      configResult,
      storedProof: serverSetupStatus.proof,
      receipt,
    });
  }, [configResult, receipt, serverSetupStatus]);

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
      if (kind === "github") setGithubConnected(true);
      if (kind === "phone") setPhoneVerified(true);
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

  return (
    <main className="mx-auto grid min-h-screen w-full max-w-7xl gap-6 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_390px] lg:px-8">
      <nav className="sticky top-0 z-30 col-span-full -mx-4 -mt-5 mb-0 flex h-11 items-center gap-2.5 border-b border-[var(--line-strong)] bg-[var(--ink)] px-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--sage)]">AfterAuth</span>
        <span className="text-[10px] text-[var(--muted)]">/</span>
        <span className="text-[13px] font-medium text-[var(--paper)]">FounderOS Research</span>
      </nav>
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
