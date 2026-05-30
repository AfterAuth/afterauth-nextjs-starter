<h1 align="center">AfterAuth Next.js Starter</h1>

<p align="center">
  <a href="https://dashboard.afterauth.com"><strong>Dashboard</strong></a> &#8226;
  <a href="https://www.npmjs.com/package/@afterauth/sdk"><strong>SDK</strong></a> &#8226;
  <a href="https://github.com/AfterAuth/afterauth-nextjs-starter/issues"><strong>Issues</strong></a>
</p>

<p align="center">
  <a href="https://afterauth.com">
    <img src=".github/afterauth-header.png" width="280" alt="AfterAuth — Control costly product access after signup. Protected actions. Decisions. Receipts.">
  </a>
</p>

## Introduction

This starter proves the AfterAuth runtime loop on a real FounderOS Research workspace. Two sample protected actions, server-only key boundary, live setup status, and decision receipts that show exactly which rule let work run.

**What this starter demonstrates:**

- Server-side `evaluateAction` before expensive work runs
- `reportCompletion` only after work succeeds
- Decision receipts with action, rule, allowance, and remaining amount
- Live setup checklist inferred from server state (not manual checkboxes)
- Trust motion milestones that upgrade access through persisted events
- Optional two-minute challenge timer for first-run motivation

**What the dashboard owns (not this starter):**

Protected actions, rulesets, bindings, runtime keys, activation configs, workspace selection, and receipt inspection.

## Quickstart

### 1. Clone

```bash
git clone https://github.com/AfterAuth/afterauth-nextjs-starter.git
cd afterauth-nextjs-starter
npm install
```

Or use the **Use this template** button on GitHub.

### 2. Configure the dashboard

1. In the [AfterAuth dashboard](https://afterauth.com), install the **FounderOS Research** starter in a workspace.
2. In **Settings**, create a `test` runtime API key for that workspace.

### 3. Set the server-only key

```bash
cp .env.local.example .env.local
```

Paste the key into `.env.local`:

```env
AFTERAUTH_API_KEY=<paste test key from AfterAuth Settings>
```

> **Do not** print the key in prompts, screenshots, commits, or browser code.
> Do not create `NEXT_PUBLIC_AFTERAUTH_API_KEY`.

### 4. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Run a protected action. Inspect the receipt here and in the dashboard.

## Protected Actions

| Action | Label | Baseline | Trust upgrade |
|--------|-------|----------|---------------|
| `research_llm_run` | Run LLM research brief | 5 briefs / week | GitHub connection supports operator-issued grant |
| `research_annotation_api` | Classify research snippets | 100 annotations / week | Phone verification upgrades to 500 / week |

## What Counts As Proof

A complete proof loop:

1. The app asks AfterAuth for a decision **before** protected work runs.
2. The receipt shows action, environment, binding, matched rule, allowance, and remaining.
3. The route reports completion **after** app-owned work succeeds.
4. The dashboard shows matching decision/completion evidence.

Build success, timer state, and manual checklist clicks are **not** proof.

## Project Structure

```
app/
  api/
    afterauth-config/route.ts    Server-only activation config loader
    setup-status/route.ts        Live setup status endpoint
    research-llm/route.ts        Protected action: LLM research
    annotation/route.ts          Protected action: annotation
    challenge/route.ts           Optional timer state
    trust/github/route.ts        GitHub trust motion
    trust/phone/route.ts         Phone verification trust motion
    _protected-work.ts           Shared evaluate/work/report helper
  page.tsx                       App shell (server component)

components/
  afterauth/                     AfterAuth runtime display components
    AfterAuthManagedAccess.tsx    Managed access with milestones
    DecisionReceipt.tsx           Receipt rendering
    SetupChecklist.tsx            Live setup status checklist
  ActionCard.tsx                 Sample action card (your app code)
  ChallengeCard.tsx              Optional timer (your app code)
  FounderOSResearchApp.tsx       Client orchestrator

lib/
  afterauth.ts                   Server-only AfterAuth client
  afterauth/protected-work.ts    Action definitions and mock work
  activation-config.ts           Config merge and milestone helpers
  challenge.ts                   Challenge timer logic
  decision.ts                    Receipt parsing from SDK response
  setup-status.ts                Live setup state derivation
  proof-store.ts                 Non-secret local proof persistence
  config-error.ts                Shared config error helpers
```

## Trust Motion: Managed Unlock

Use the annotation action to prove event-backed access upgrades:

1. Run `research_annotation_api` before verifying phone.
2. Confirm the receipt shows the baseline rule and no milestone event.
3. Click **Verify phone**. The starter reports `phone_verified` via `afterauth.reportEvent`.
4. Run `research_annotation_api` again.
5. Confirm the receipt names `research_annotation_api_phone_verified_weekly` with 500/week.

The phone cookie is a UI hint only. Persisted AfterAuth event evidence drives the upgrade.

## Two-Minute Challenge

Optional. Get your first protected action receipt in under two minutes.

The timer persists locally in `.afterauth-challenge/state.json` (gitignored). It is not proof, anti-cheat, or a leaderboard. Receipt evidence is proof. Deleting the state file resets only the timer.

## Tech Stack

| Dependency | Version |
|-----------|---------|
| Next.js | 16.2.6 |
| React | 19.2.4 |
| @afterauth/sdk | 0.1.2 |
| Tailwind CSS | 4.x |
| TypeScript | 5.x |

<!-- <p align="center">
  <img src=".github/decision-receipt.png" width="480" alt="AfterAuth decision receipt showing action, policy, cap remaining, signals, and response time">
</p> -->

## License

MIT
