import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import "firebase/compat/storage";

const projectId = "demo-chalte";
const bucketUrl = `gs://${projectId}`;

let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    storage: {
      host: "127.0.0.1",
      port: 9199,
      rules: readFileSync("firebase/storage.rules", "utf8"),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearStorage();
});

after(async () => {
  await testEnv?.cleanup();
});

function storageFor(uid, claims = {}) {
  const context =
    uid === null ? testEnv.unauthenticatedContext() : testEnv.authenticatedContext(uid, claims);
  return context.storage(bucketUrl);
}

function upload(uid, path, body, contentType, claims = {}) {
  const ref = storageFor(uid, claims).ref(path);
  return ref.putString(body, "raw", { contentType });
}

function metadata(uid, path, claims = {}) {
  return storageFor(uid, claims).ref(path).getMetadata();
}

function remove(uid, path, claims = {}) {
  return storageFor(uid, claims).ref(path).delete();
}

describe("verificationDocuments", () => {
  test("owner can upload and read an image or PDF in their own folder", async () => {
    const imagePath = "verificationDocuments/rider-1/license.jpg";
    await assertSucceeds(upload("rider-1", imagePath, "jpeg-bytes", "image/jpeg"));
    await assertSucceeds(metadata("rider-1", imagePath));

    const pdfPath = "verificationDocuments/rider-1/rc.pdf";
    await assertSucceeds(upload("rider-1", pdfPath, "%PDF-1.4", "application/pdf"));
  });

  test("owner cannot upload to another user's folder", async () => {
    await assertFails(
      upload("rider-2", "verificationDocuments/rider-1/license.jpg", "x", "image/jpeg"),
    );
  });

  test("unauthenticated users cannot upload or read", async () => {
    const path = "verificationDocuments/rider-1/license.jpg";
    await assertSucceeds(upload("rider-1", path, "jpeg-bytes", "image/jpeg"));
    await assertFails(upload(null, path, "jpeg-bytes", "image/jpeg"));
    await assertFails(metadata(null, path));
  });

  test("only the owner and admins can read verification documents", async () => {
    const path = "verificationDocuments/rider-1/license.jpg";
    await assertSucceeds(upload("rider-1", path, "jpeg-bytes", "image/jpeg"));
    await assertSucceeds(metadata("rider-1", path));
    await assertFails(metadata("rider-2", path));
    await assertSucceeds(metadata("admin-1", path, { admin: true }));
  });

  test("disallowed content types and empty files are rejected", async () => {
    await assertFails(
      upload("rider-1", "verificationDocuments/rider-1/note.txt", "hello", "text/plain"),
    );
    await assertFails(
      upload("rider-1", "verificationDocuments/rider-1/empty.jpg", "", "image/jpeg"),
    );
    await assertFails(
      upload(
        "rider-1",
        "verificationDocuments/rider-1/licence.svg",
        "<svg xmlns='http://www.w3.org/2000/svg'/>",
        "image/svg+xml",
      ),
    );
  });

  test("rejected member can replace their licence file on resubmission", async () => {
    const path = "verificationDocuments/member-9/licence.jpg";
    await assertSucceeds(upload("member-9", path, "first-upload", "image/jpeg"));
    await assertSucceeds(upload("member-9", path, "resubmission-upload", "image/jpeg"));
    await assertFails(upload("member-9", path, "x", "image/svg+xml"));
  });

  test("verification documents cannot be deleted by clients", async () => {
    const path = "verificationDocuments/rider-1/license.jpg";
    await assertSucceeds(upload("rider-1", path, "jpeg-bytes", "image/jpeg"));
    await assertFails(remove("rider-1", path));
    await assertFails(remove("admin-1", path, { admin: true }));
  });
});

describe("profilePhotos", () => {
  test("owner can upload, read and delete their profile photo", async () => {
    const path = "profilePhotos/rider-1/avatar.jpg";
    await assertSucceeds(upload("rider-1", path, "jpeg-bytes", "image/jpeg"));
    await assertSucceeds(metadata("rider-1", path));
    await assertSucceeds(remove("rider-1", path));
  });

  test("any signed-in user can read profile photos, but not unauthenticated users", async () => {
    const path = "profilePhotos/rider-1/avatar.jpg";
    await assertSucceeds(upload("rider-1", path, "jpeg-bytes", "image/jpeg"));
    await assertSucceeds(metadata("rider-2", path));
    await assertFails(metadata(null, path));
  });

  test("only the owner can upload or delete their profile photo", async () => {
    const path = "profilePhotos/rider-1/avatar.jpg";
    await assertSucceeds(upload("rider-1", path, "jpeg-bytes", "image/jpeg"));
    await assertFails(upload("rider-2", path, "jpeg-bytes", "image/jpeg"));
    await assertFails(remove("rider-2", path));
  });

  test("profile photos must be images and are size limited", async () => {
    await assertFails(upload("rider-1", "profilePhotos/rider-1/avatar.txt", "hello", "text/plain"));
    await assertFails(upload("rider-1", "profilePhotos/rider-1/empty.jpg", "", "image/jpeg"));
    const tooLarge = "a".repeat(5 * 1024 * 1024 + 1);
    await assertFails(upload("rider-1", "profilePhotos/rider-1/huge.jpg", tooLarge, "image/jpeg"));
  });
});
