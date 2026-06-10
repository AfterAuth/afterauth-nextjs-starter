import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { getAfterAuthRuntimeEnvStatus, hasAfterAuthRuntimeEnv } from "@/lib/runtime-env";

test("development runtime env requires the local env handoff file", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "afterauth-env-"));
  const envFilePath = path.join(dir, ".env.local");

  try {
    assert.equal(hasAfterAuthRuntimeEnv({
      apiKey: "ak_test_in_memory",
      nodeEnv: "development",
      envFilePath,
    }), false);

    writeFileSync(envFilePath, "AFTERAUTH_API_KEY=ak_test_in_file\n");

    assert.equal(hasAfterAuthRuntimeEnv({
      apiKey: "ak_test_in_memory",
      nodeEnv: "development",
      envFilePath,
    }), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("non-development runtime env can come from process env only", () => {
  assert.equal(hasAfterAuthRuntimeEnv({
    apiKey: "ak_live_in_process",
    nodeEnv: "production",
    envFilePath: "/definitely/missing/.env.local",
  }), true);
});

test("development runtime env explains the env.local filename typo", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "afterauth-env-"));

  try {
    writeFileSync(path.join(dir, "env.local"), "AFTERAUTH_API_KEY=ak_test_in_typo_file\n");

    const status = getAfterAuthRuntimeEnvStatus({
      apiKey: "ak_test_in_memory",
      nodeEnv: "development",
      envFilePath: path.join(dir, ".env.local"),
    });

    assert.equal(status.present, false);
    assert.match(status.message, /Rename env\.local to \.env\.local/);
    assert.match(status.message, /Rename/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
