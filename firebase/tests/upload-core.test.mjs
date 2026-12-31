import assert from "node:assert/strict";
import test from "node:test";

import {
  buildStorageUploadUrl,
  classifyHttpUploadFailure,
  extensionForMime,
  normalizeMimeType,
  parseStorageUploadResponse,
  progressPercent,
  uploadWithRetry,
  validateLicenceFile,
  validateProfilePhoto,
  verificationStoragePath,
  LICENCE_MAX_BYTES,
} from "../../apps/app/src/lib/uploadCore.ts";
import {
  canSubmitVerification,
  isVerifiedMember,
  verificationStatusLabel,
  verificationStatusOf,
} from "../../apps/app/src/lib/verification.ts";

test("licence path is deterministic per member and type", () => {
  assert.equal(verificationStoragePath("member_1", "image/jpeg"), "verificationDocuments/member_1/licence.jpg");
  assert.equal(verificationStoragePath("member_1", "application/pdf"), "verificationDocuments/member_1/licence.pdf");
  assert.throws(() => verificationStoragePath("../other", "image/jpeg"));
  assert.throws(() => verificationStoragePath("a/b", "image/jpeg"));
});

test("storage upload URL targets the simple upload endpoint", () => {
  const url = buildStorageUploadUrl("chalte.firebasestorage.app", "verificationDocuments/uid-1/licence.jpg");
  assert.equal(
    url,
    "https://firebasestorage.googleapis.com/v0/b/chalte.firebasestorage.app/o?uploadType=media&name=verificationDocuments%2Fuid-1%2Flicence.jpg",
  );
  assert.throws(() => buildStorageUploadUrl("", "verificationDocuments/uid-1/licence.jpg"));
  assert.throws(() => buildStorageUploadUrl("bucket", "verificationDocuments/../licence.jpg"));
});

test("licence validation accepts supported images and PDF, rejects the rest", () => {
  assert.equal(validateLicenceFile({ mimeType: "application/pdf", fileName: "a.pdf", size: 1000 }).ok, true);
  assert.equal(validateLicenceFile({ mimeType: "image/png", fileName: "a.png", size: 1000 }).ok, true);
  assert.equal(validateLicenceFile({ mimeType: "image/jpg", fileName: "a.jpg", size: 1000 }).ok, true);
  const fallback = validateLicenceFile({ mimeType: null, fileName: "licence.JPG", size: 1000 });
  assert.equal(fallback.ok, true);
  assert.equal(fallback.mimeType, "image/jpeg");
  assert.equal(validateLicenceFile({ mimeType: "image/svg+xml", fileName: "a.svg", size: 1000 }).ok, false);
  assert.equal(validateLicenceFile({ mimeType: "application/zip", fileName: "a.zip", size: 1000 }).ok, false);
  assert.equal(validateLicenceFile({ mimeType: "image/jpeg", fileName: "a.jpg", size: LICENCE_MAX_BYTES }).ok, true);
  assert.equal(validateLicenceFile({ mimeType: "image/jpeg", fileName: "a.jpg", size: LICENCE_MAX_BYTES + 1 }).ok, false);
  assert.equal(validateLicenceFile({ mimeType: "image/jpeg", fileName: "a.jpg", size: 0 }).ok, false);
});

test("profile photo validation allows images only", () => {
  assert.equal(validateProfilePhoto({ mimeType: "image/webp", fileName: "a.webp", size: 100 }).ok, true);
  assert.equal(validateProfilePhoto({ mimeType: "application/pdf", fileName: "a.pdf", size: 100 }).ok, false);
  assert.equal(validateProfilePhoto({ mimeType: "image/svg+xml", fileName: "a.svg", size: 100 }).ok, false);
  assert.equal(normalizeMimeType("image/heic", "a.heic"), "image/heic");
  assert.equal(extensionForMime("image/jpeg"), "jpg");
});

test("HTTP failures are classified for retry and user messages", () => {
  assert.equal(classifyHttpUploadFailure(401).code, "unauthenticated");
  assert.equal(classifyHttpUploadFailure(401).retryable, false);
  assert.equal(classifyHttpUploadFailure(403).code, "unauthorized");
  assert.equal(classifyHttpUploadFailure(413).retryable, false);
  assert.equal(classifyHttpUploadFailure(500).retryable, true);
  assert.equal(classifyHttpUploadFailure(503).retryable, true);
  assert.equal(classifyHttpUploadFailure(429).retryable, true);
  for (const status of [400, 401, 403, 412, 413, 429, 500, 503]) {
    const failure = classifyHttpUploadFailure(status);
    assert.equal(failure.ok, false);
    assert.ok(failure.message.length > 0);
    assert.ok(!/Bearer/i.test(failure.message));
  }
});

test("upload response must match the requested storage path", () => {
  const body = JSON.stringify({ name: "verificationDocuments/u1/licence.jpg", contentType: "image/jpeg", size: "2048" });
  const parsed = parseStorageUploadResponse(body, "verificationDocuments/u1/licence.jpg");
  assert.equal(parsed.ok, true);
  assert.equal(parsed.contentType, "image/jpeg");
  assert.equal(parsed.size, 2048);
  assert.equal(parseStorageUploadResponse(body, "verificationDocuments/u1/licence.pdf").ok, false);
  assert.equal(parseStorageUploadResponse("not json", "verificationDocuments/u1/licence.jpg").ok, false);
});

test("retryable upload failures retry with backoff, others do not", async () => {
  const waits = [];
  const retries = [];
  let calls = 0;
  const result = await uploadWithRetry(
    async () => {
      calls += 1;
      if (calls < 3) {
        return { ok: false, code: "network", message: "offline", retryable: true };
      }
      return { ok: true, storagePath: "verificationDocuments/u1/licence.jpg" };
    },
    {
      wait: async (ms) => {
        waits.push(ms);
      },
      onRetry: (number, left) => retries.push([number, left]),
    },
  );
  assert.equal(result.ok, true);
  assert.equal(calls, 3);
  assert.deepEqual(waits, [1000, 2500]);
  assert.deepEqual(retries, [
    [1, 2],
    [2, 1],
  ]);

  let attempts = 0;
  const denied = await uploadWithRetry(
    async () => {
      attempts += 1;
      return { ok: false, code: "unauthorized", message: "denied", retryable: false };
    },
    { wait: async () => {} },
  );
  assert.equal(denied.ok, false);
  assert.equal(attempts, 1);

  let networkAttempts = 0;
  const exhausted = await uploadWithRetry(
    async () => {
      networkAttempts += 1;
      return { ok: false, code: "network", message: "offline", retryable: true };
    },
    { attempts: 3, wait: async () => {} },
  );
  assert.equal(exhausted.ok, false);
  assert.equal(networkAttempts, 3);
  assert.equal(progressPercent(50, 200), 0.25);
  assert.equal(progressPercent(300, 200), 1);
  assert.equal(progressPercent(10, 0), 0);
});

test("one-time verification rules: approved is permanent, rejected can resubmit", () => {
  assert.equal(isVerifiedMember({ status: "approved" }), true);
  assert.equal(isVerifiedMember({ status: "pending" }), false);
  assert.equal(isVerifiedMember({ status: "rejected" }), false);
  assert.equal(isVerifiedMember(null), false);
  assert.equal(canSubmitVerification(null), true);
  assert.equal(canSubmitVerification({ status: "rejected" }), true);
  assert.equal(canSubmitVerification({ status: "pending" }), false);
  assert.equal(canSubmitVerification({ status: "approved" }), false);
  assert.equal(canSubmitVerification({ status: "suspended" }), false);
  assert.equal(verificationStatusOf({ status: "something" }), null);
  assert.equal(verificationStatusLabel("approved"), "Verified member");
  assert.equal(verificationStatusLabel(null), "Not verified");
});
