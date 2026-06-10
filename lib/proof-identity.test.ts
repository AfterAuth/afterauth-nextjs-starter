import assert from "node:assert/strict";
import test from "node:test";

import {
  classifyStoredProof,
  computeKeyFingerprint,
  parseSetupProof,
  type StoredSetupProof,
} from "@/lib/proof-identity";

function storedProof(overrides: Partial<StoredSetupProof> = {}): StoredSetupProof {
  return {
    action: "research_annotation_api",
    receiptId: "dec_abc123",
    requestId: "req_abc123",
    environment: "test",
    completionEventType: "research_annotation_api_completed",
    completedAt: "2026-06-09T10:00:00.000Z",
    keyFingerprint: computeKeyFingerprint("sk_test_key_one"),
    ...overrides,
  };
}

test("fingerprint is stable, short, and never derived from a missing key", () => {
  const fp = computeKeyFingerprint("sk_test_key_one");
  assert.equal(fp, computeKeyFingerprint("sk_test_key_one"));
  assert.equal(fp?.length, 12);
  assert.notEqual(fp, computeKeyFingerprint("sk_test_key_two"));
  assert.equal(computeKeyFingerprint(""), null);
  assert.equal(computeKeyFingerprint(null), null);
  assert.equal(computeKeyFingerprint(undefined), null);
});

test("proof written with the current key classifies as current", () => {
  const current = computeKeyFingerprint("sk_test_key_one");
  assert.equal(classifyStoredProof(storedProof(), current), "current");
});

test("proof from a rotated key classifies as historical, never current", () => {
  const rotated = computeKeyFingerprint("sk_test_key_two");
  assert.equal(classifyStoredProof(storedProof(), rotated), "historical");
});

test("legacy proof.json without a fingerprint is historical by definition", () => {
  const legacy = storedProof({ keyFingerprint: null });
  assert.equal(classifyStoredProof(legacy, computeKeyFingerprint("sk_test_key_one")), "historical");
});

test("missing current key cannot vouch for any stored proof", () => {
  assert.equal(classifyStoredProof(storedProof(), null), "historical");
});

test("no stored proof classifies as null, not historical", () => {
  assert.equal(classifyStoredProof(null, computeKeyFingerprint("sk_test_key_one")), null);
});

test("parse round-trips a stored proof including its fingerprint", () => {
  const proof = storedProof();
  const parsed = parseSetupProof(JSON.parse(JSON.stringify(proof)));
  assert.deepEqual(parsed, proof);
});

test("parse treats a legacy file without fingerprint fields as fingerprint-null", () => {
  const legacy = {
    action: "research_annotation_api",
    receiptId: "dec_old",
    requestId: "req_old",
    environment: "test",
    completionEventType: "research_annotation_api_completed",
    completedAt: "2026-06-01T10:00:00.000Z",
  };
  const parsed = parseSetupProof(legacy);
  assert.equal(parsed?.keyFingerprint, null);
  assert.equal(parsed?.receiptId, "dec_old");
});

test("parse rejects malformed payloads without crashing", () => {
  assert.equal(parseSetupProof(null), null);
  assert.equal(parseSetupProof("garbage"), null);
  assert.equal(parseSetupProof([]), null);
  assert.equal(parseSetupProof({ receiptId: 42 }), null);
});
