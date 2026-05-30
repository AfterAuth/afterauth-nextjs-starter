import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { ChallengeCard } from "@/components/ChallengeCard";
import { addChallengeTime, initialChallengeState, startChallenge, viewChallenge } from "@/lib/challenge";

test("challenge card keeps setup optional and receipt-based", () => {
  const markup = renderToStaticMarkup(
    <ChallengeCard
      challenge={viewChallenge(initialChallengeState(), null, new Date("2026-05-30T12:00:00.000Z"))}
      onStart={() => undefined}
      onAddTime={() => undefined}
      onUndoTime={() => undefined}
      pending={false}
    />,
  );

  assert.match(markup, /Two-minute challenge/);
  assert.match(markup, /Optional two-minute challenge timer/);
  assert.match(markup, /Start when your dashboard setup and server-only env handoff are ready/);
  assert.match(markup, /No pause/);
  assert.match(markup, /Start challenge/);
  assert.match(markup, /Add 1 min/);
  assert.match(markup, /Undo/);
});

test("challenge card disables undo when live ticking has consumed added time", () => {
  const originalDateNow = Date.now;
  Date.now = () => new Date("2026-05-30T12:02:30.000Z").getTime();

  try {
    const started = startChallenge(initialChallengeState(), new Date("2026-05-30T12:00:00.000Z"));
    const snoozed = addChallengeTime(started, new Date("2026-05-30T12:00:15.000Z"));
    const staleChallenge = viewChallenge(snoozed, null, new Date("2026-05-30T12:00:15.000Z"));
    const markup = renderToStaticMarkup(
      <ChallengeCard
        challenge={staleChallenge}
        onStart={() => undefined}
        onAddTime={() => undefined}
        onUndoTime={() => undefined}
        pending={false}
      />,
    );

    assert.match(markup, /<button[^>]*disabled=""[^>]*>Undo<\/button>/);
  } finally {
    Date.now = originalDateNow;
  }
});
