"use client";

import { useEffect, useMemo, useState } from "react";

import { CHALLENGE_WINDOW_MS } from "@/lib/challenge";
import type { ChallengeView } from "@/lib/challenge";

type ChallengeCardProps = {
  challenge: ChallengeView | null;
  onStart: () => void;
  onAddTime: () => void;
  onUndoTime: () => void;
  pending: boolean;
  variant?: "dock" | "wedge";
};

export function ChallengeCard({ challenge, onStart, onAddTime, onUndoTime, pending, variant = "dock" }: ChallengeCardProps) {
  const status = challenge?.status ?? "not_started";
  const started = Boolean(challenge?.startedAt);
  const complete = status === "complete";
  const canSnooze = started && !complete;
  const now = useTicker(started && !complete);
  const live = useMemo(() => liveTimer(challenge, now), [challenge, now]);
  const latestUndoAmountMs = latestUndoableSnoozeAmount(challenge);
  const canUndo = Boolean(challenge?.canUndoTime && latestUndoAmountMs !== null && live.remainingMs >= latestUndoAmountMs && !complete);
  const progress = Math.min(1, Math.max(0, live.elapsedMs / live.totalWindowMs));
  const handRotation = progress * 360;

  return (
    <section
      className={`challenge-clock challenge-clock--${variant} challenge-clock--${status}`}
      aria-label="Optional two-minute challenge timer"
      aria-describedby="challenge-proof-copy"
    >
      <div className="challenge-clock__bells" aria-hidden="true">
        <span />
        <span />
      </div>

      <div className="challenge-clock__topline">
        <span>Two-minute challenge</span>
        <span>{statusLabel(status)}</span>
      </div>

      <div className="challenge-clock__body">
        <div className="challenge-clock__face" aria-hidden="true">
          <span className="challenge-clock__tick challenge-clock__tick--top" />
          <span className="challenge-clock__tick challenge-clock__tick--right" />
          <span className="challenge-clock__tick challenge-clock__tick--bottom" />
          <span className="challenge-clock__tick challenge-clock__tick--left" />
          <span className="challenge-clock__hand challenge-clock__hand--slow" style={{ transform: `rotate(${handRotation / 12}deg)` }} />
          <span className="challenge-clock__hand challenge-clock__hand--fast" style={{ transform: `rotate(${handRotation}deg)` }} />
          <span className="challenge-clock__pin" />
        </div>

        <div className="challenge-clock__copy">
          <div className="challenge-clock__digits" aria-live="polite" role="status">{displayTime(live.remainingMs, status)}</div>
          <h2>Optionally race your first protected action.</h2>
          <p id="challenge-proof-copy">{challenge?.proofSummary ?? "Start when your dashboard setup and server-only env handoff are ready. Receipt proof is the finish line."}</p>
        </div>
      </div>

      <div className="challenge-clock__controls">
        <button
          type="button"
          onClick={onStart}
          disabled={pending || started || complete}
          className="challenge-clock__button challenge-clock__button--primary"
          aria-label={started ? "Challenge timer already started" : "Start optional challenge timer"}
        >
          {started ? "Timer started" : "Start challenge"}
        </button>
        <button
          type="button"
          onClick={onAddTime}
          disabled={pending || !canSnooze}
          className="challenge-clock__button challenge-clock__button--snooze"
          aria-label="Add one minute to the optional challenge timer"
        >
          Add 1 min
        </button>
        <button
          type="button"
          onClick={onUndoTime}
          disabled={pending || !canUndo}
          className="challenge-clock__button challenge-clock__button--undo"
          aria-label="Undo the latest unconsumed added minute"
        >
          Undo
        </button>
        <span className="challenge-clock__snoozes">{snoozeCopy(challenge)}</span>
      </div>
    </section>
  );
}

function statusLabel(status: ChallengeView["status"] | "not_started"): string {
  switch (status) {
    case "complete":
      return "receipt proof";
    case "decision_only":
      return "decision only";
    case "expired":
      return "expired";
    case "running":
      return "running";
    case "not_started":
    default:
      return "optional";
  }
}

function useTicker(enabled: boolean): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled) return undefined;

    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [enabled]);

  return now;
}

function liveTimer(challenge: ChallengeView | null, now: number): {
  elapsedMs: number;
  remainingMs: number;
  totalWindowMs: number;
} {
  if (!challenge?.startedAt) {
    return {
      elapsedMs: 0,
      remainingMs: CHALLENGE_WINDOW_MS,
      totalWindowMs: CHALLENGE_WINDOW_MS,
    };
  }

  const startedAt = Date.parse(challenge.startedAt);
  const completedAt = challenge.completedAt ? Date.parse(challenge.completedAt) : null;
  const totalWindowMs = challenge.totalWindowMs || CHALLENGE_WINDOW_MS;
  const elapsedMs = Math.max(0, (completedAt ?? now) - startedAt);

  return {
    elapsedMs,
    remainingMs: Math.max(0, totalWindowMs - elapsedMs),
    totalWindowMs,
  };
}

function displayTime(remainingMs: number, status: ChallengeView["status"] | "not_started"): string {
  if (status === "complete") return "Proof";
  if (status === "expired") return "0:00";

  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function latestUndoableSnoozeAmount(challenge: ChallengeView | null): number | null {
  const adjustment = challenge?.adjustments.findLast((item) => item.kind === "snooze" && item.undoneAt === null);
  return adjustment?.amountMs ?? null;
}

function snoozeCopy(challenge: ChallengeView | null): string {
  if (!challenge?.startedAt) return "No pause. Snooze has an undo.";
  if (challenge.status === "complete") {
    return `Completed at ${new Date(challenge.completedAt ?? challenge.startedAt).toLocaleTimeString()}.`;
  }
  if (challenge.snoozeCount === 0) return "No pause. Snooze if life happens.";
  return `${challenge.snoozeCount} snooze${challenge.snoozeCount === 1 ? "" : "s"} used. Clock still watching.`;
}
