import assert from "node:assert/strict";
import test from "node:test";

import {
  HOSTED_DASHBOARD_ORIGIN,
  buildDashboardSetupUrl,
  resolveDashboardOrigin,
} from "@/lib/dashboard-origin";

test("no env var resolves to the hosted dashboard, never a localhost guess", () => {
  assert.deepEqual(resolveDashboardOrigin(undefined), { origin: HOSTED_DASHBOARD_ORIGIN, explicit: false });
  assert.deepEqual(resolveDashboardOrigin(null), { origin: HOSTED_DASHBOARD_ORIGIN, explicit: false });
  assert.deepEqual(resolveDashboardOrigin("  "), { origin: HOSTED_DASHBOARD_ORIGIN, explicit: false });
});

test("explicit env var origin is used and marked explicit", () => {
  assert.deepEqual(resolveDashboardOrigin("http://localhost:3003"), {
    origin: "http://localhost:3003",
    explicit: true,
  });
  assert.deepEqual(resolveDashboardOrigin("https://dashboard.staging.example.com/some/path"), {
    origin: "https://dashboard.staging.example.com",
    explicit: true,
  });
});

test("malformed env var falls back to hosted instead of producing a dead link", () => {
  assert.deepEqual(resolveDashboardOrigin("not-a-url"), { origin: HOSTED_DASHBOARD_ORIGIN, explicit: false });
});

test("setup URL carries starterOrigin and returnTo for the claim page", () => {
  const href = buildDashboardSetupUrl({
    dashboardOrigin: HOSTED_DASHBOARD_ORIGIN,
    starterOrigin: "http://localhost:3000",
    returnTo: "http://localhost:3000/",
  });
  const url = new URL(href);
  assert.equal(url.origin, HOSTED_DASHBOARD_ORIGIN);
  assert.equal(url.pathname, "/activation/connect-starter");
  assert.equal(url.searchParams.get("starterOrigin"), "http://localhost:3000");
  assert.equal(url.searchParams.get("returnTo"), "http://localhost:3000/");
});
