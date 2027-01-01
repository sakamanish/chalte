import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";

const projectId = "demo-chalte";

let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: readFileSync("firebase/firestore.rules", "utf8"),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

after(async () => {
  await testEnv?.cleanup();
});

function dbFor(uid, claims = {}) {
  return testEnv.authenticatedContext(uid, claims).firestore();
}

function newUserDoc(overrides = {}) {
  return {
    phone: "+919876543210",
    name: "Test Rider",
    role: "rider",
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

function newUserRecord(overrides = {}) {
  return {
    phone: "+919876543210",
    name: "Test Rider",
    role: "rider",
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("users", () => {
  test("owner can create their rider profile", async () => {
    const db = dbFor("rider-1");
    await assertSucceeds(setDoc(doc(db, "users/rider-1"), newUserDoc()));
  });

  test("owner can register with a valid gender and invalid genders are rejected", async () => {
    const rider = dbFor("rider-1");
    await assertSucceeds(setDoc(doc(rider, "users/rider-1"), newUserDoc({ gender: "female" })));
    await testEnv.clearFirestore();
    await assertFails(setDoc(doc(rider, "users/rider-1"), newUserDoc({ gender: "robot" })));
  });

  test("owner cannot create a profile for another user", async () => {
    const db = dbFor("rider-1");
    await assertFails(setDoc(doc(db, "users/rider-2"), newUserDoc()));
  });

  test("owner cannot create themselves as admin or driver with isActive false", async () => {
    const rider = dbFor("rider-1");
    await assertFails(setDoc(doc(rider, "users/rider-1"), newUserDoc({ role: "admin" })));
    await assertFails(setDoc(doc(rider, "users/rider-1"), newUserDoc({ role: "driver" })));
    await assertFails(setDoc(doc(rider, "users/rider-1"), newUserDoc({ isActive: false })));
  });

  test("owner cannot change role or phone after creation", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users/rider-1"), newUserRecord());
    });
    const db = dbFor("rider-1");
    await assertSucceeds(
      updateDoc(doc(db, "users/rider-1"), {
        name: "Renamed",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(updateDoc(doc(db, "users/rider-1"), { role: "admin" }));
    await assertFails(updateDoc(doc(db, "users/rider-1"), { phone: "+919000000000" }));
  });

  test("users cannot read other profiles", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users/rider-1"), newUserRecord());
    });
    await assertFails(getDoc(doc(dbFor("rider-2"), "users/rider-1")));
  });

  test("admin can create, read and delete user profiles", async () => {
    const admin = dbFor("admin-1", { admin: true });
    await assertSucceeds(setDoc(doc(admin, "users/driver-1"), newUserDoc({ role: "driver" })));
    await assertSucceeds(getDoc(doc(admin, "users/driver-1")));
    await assertSucceeds(deleteDoc(doc(admin, "users/driver-1")));
  });

  test("non-admin with admin flag unset cannot act as admin", async () => {
    const user = dbFor("rider-2", { admin: false });
    await assertFails(getDoc(doc(user, "users/rider-1")));
    await assertFails(setDoc(doc(user, "users/rider-1"), newUserDoc()));
  });

  test("unauthenticated users cannot access profiles", async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, "users/rider-1")));
    await assertFails(setDoc(doc(anon, "users/rider-1"), newUserDoc()));
  });
});

describe("verification documents", () => {
  function newVerificationDoc(uid, overrides = {}) {
    return {
      userId: uid,
      type: "license",
      storagePath: `verificationDocuments/${uid}/license.jpg`,
      status: "pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  test("user can submit a pending verification document for their own folder", async () => {
    const db = dbFor("rider-1");
    await assertSucceeds(
      setDoc(doc(db, "verificationDocuments/doc-1"), newVerificationDoc("rider-1")),
    );
  });

  test("user cannot self-approve or reference another user's folder", async () => {
    const db = dbFor("rider-1");
    await assertFails(
      setDoc(
        doc(db, "verificationDocuments/doc-1"),
        newVerificationDoc("rider-1", { status: "approved" }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "verificationDocuments/doc-1"),
        newVerificationDoc("rider-1", {
          storagePath: "verificationDocuments/rider-2/license.jpg",
        }),
      ),
    );
  });

  test("verification documents are private to owner and admin", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "verificationDocuments/doc-1"),
        newVerificationDoc("rider-1"),
      );
    });
    await assertFails(getDoc(doc(dbFor("rider-2"), "verificationDocuments/doc-1")));
    await assertFails(
      getDoc(doc(testEnv.unauthenticatedContext().firestore(), "verificationDocuments/doc-1")),
    );
    await assertSucceeds(getDoc(doc(dbFor("rider-1"), "verificationDocuments/doc-1")));
  });

  test("only admin can approve verification documents", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "verificationDocuments/doc-1"),
        newVerificationDoc("rider-1"),
      );
    });
    await assertFails(
      updateDoc(doc(dbFor("rider-1"), "verificationDocuments/doc-1"), {
        status: "approved",
      }),
    );
    await assertSucceeds(
      updateDoc(doc(dbFor("admin-1", { admin: true }), "verificationDocuments/doc-1"), {
        status: "approved",
      }),
    );
  });
});

describe("drivers, rides, bookings, otpSessions and auditLogs", () => {
  test("driver profile is readable by owner but writable only by admin", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "drivers/driver-1"), {
        userId: "driver-1",
        status: "approved",
      });
    });
    await assertSucceeds(getDoc(doc(dbFor("driver-1"), "drivers/driver-1")));
    await assertFails(
      setDoc(doc(dbFor("driver-1"), "drivers/driver-1"), {
        status: "approved",
      }),
    );
    await assertSucceeds(
      setDoc(doc(dbFor("admin-1", { admin: true }), "drivers/driver-1"), {
        status: "approved",
      }),
    );
  });

  test("profile extras: email and photoURL validated on create and update, role stays locked", async () => {
    await assertSucceeds(
      setDoc(
        doc(dbFor("profile-1"), "users/profile-1"),
        newUserDoc({
          email: "rider@example.com",
          photoURL: "https://firebasestorage.googleapis.com/a.png",
        }),
      ),
    );
    await assertFails(
      setDoc(doc(dbFor("profile-2"), "users/profile-2"), newUserDoc({ email: "not-an-email" })),
    );
    await assertFails(
      setDoc(
        doc(dbFor("profile-3"), "users/profile-3"),
        newUserDoc({ photoURL: "javascript:alert(1)" }),
      ),
    );
    await assertSucceeds(
      setDoc(
        doc(dbFor("profile-1"), "users/profile-1"),
        { name: "Updated Rider", email: "new@example.com", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        doc(dbFor("profile-1"), "users/profile-1"),
        { name: "Updated Rider", role: "admin", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        doc(dbFor("profile-1"), "users/profile-1"),
        { name: "Updated Rider", email: "bad@", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
  });

  test("driver applications: owner submits pending only; only admin can approve or reject", async () => {
    const application = (overrides = {}) => ({
      licenseNumber: "DL0420110149646",
      licenceStoragePath: "verificationDocuments/applicant-1/licence.jpg",
      vehicle: {
        make: "Maruti",
        model: "Ertiga",
        registrationNumber: "KA01AB1234",
        passengerSeats: 4,
      },
      status: "pending",
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...overrides,
    });

    // Owner cannot self-approve on create.
    await assertFails(
      setDoc(doc(dbFor("applicant-1"), "drivers/applicant-1"), application({ status: "approved" })),
    );
    // Path outside the owner's folder is rejected.
    await assertFails(
      setDoc(
        doc(dbFor("applicant-1"), "drivers/applicant-1"),
        application({ licenceStoragePath: "verificationDocuments/other-1/licence.jpg" }),
      ),
    );
    // Invalid vehicle registration / seats are rejected.
    await assertFails(
      setDoc(
        doc(dbFor("applicant-1"), "drivers/applicant-1"),
        application({
          vehicle: {
            make: "Maruti",
            model: "Ertiga",
            registrationNumber: "INVALID",
            passengerSeats: 4,
          },
        }),
      ),
    );
    await assertFails(
      setDoc(
        doc(dbFor("applicant-1"), "drivers/applicant-1"),
        application({
          vehicle: {
            make: "Maruti",
            model: "Ertiga",
            registrationNumber: "KA01AB1234",
            passengerSeats: 9,
          },
        }),
      ),
    );

    // Valid pending application succeeds; owner can read it.
    await assertSucceeds(setDoc(doc(dbFor("applicant-1"), "drivers/applicant-1"), application()));
    await assertSucceeds(getDoc(doc(dbFor("applicant-1"), "drivers/applicant-1")));
    // Another user cannot read it.
    await assertFails(getDoc(doc(dbFor("rider-1"), "drivers/applicant-1")));

    // Owner cannot set status while pending.
    await assertFails(
      setDoc(
        doc(dbFor("applicant-1"), "drivers/applicant-1"),
        { status: "approved", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );

    // Admin can approve and reject.
    await assertSucceeds(
      setDoc(
        doc(dbFor("admin-1", { admin: true }), "drivers/applicant-1"),
        { status: "approved", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
    await assertSucceeds(
      setDoc(
        doc(dbFor("admin-1", { admin: true }), "drivers/applicant-1"),
        { status: "rejected", reviewNote: "Licence photo unclear", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );

    // A rejected applicant may resubmit, always back to pending.
    await assertSucceeds(
      setDoc(
        doc(dbFor("applicant-1"), "drivers/applicant-1"),
        application({ licenceStoragePath: "verificationDocuments/applicant-1/licence-2.jpg" }),
      ),
    );
    await assertFails(
      setDoc(doc(dbFor("applicant-1"), "drivers/applicant-1"), application({ status: "approved" })),
    );
  });

  test("admins can list driver applications and review them; other users cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "drivers/applicant-1"), { status: "pending" });
      await setDoc(doc(ctx.firestore(), "drivers/applicant-2"), { status: "pending" });
    });

    await assertFails(getDocs(collection(dbFor("applicant-1"), "drivers")));
    await assertSucceeds(getDocs(collection(dbFor("admin-1", { admin: true }), "drivers")));

    // No self-approval and no approving someone else.
    await assertFails(
      setDoc(
        doc(dbFor("applicant-1"), "drivers/applicant-1"),
        { status: "approved", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        doc(dbFor("applicant-2"), "drivers/applicant-1"),
        { status: "approved", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );

    // A claim that is not the boolean true does not grant admin access.
    const stringClaimAdmin = dbFor("fake-admin", { admin: "true" });
    await assertFails(getDocs(collection(stringClaimAdmin, "drivers")));
    await assertFails(
      setDoc(
        doc(stringClaimAdmin, "drivers/applicant-1"),
        { status: "approved", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );

    // An admin records the review fields.
    await assertSucceeds(
      setDoc(
        doc(dbFor("admin-1", { admin: true }), "drivers/applicant-1"),
        {
          status: "approved",
          reviewedBy: "admin-1",
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ),
    );
  });

  function ridePayload(overrides = {}) {
    return {
      driverId: "driver-1",
      origin: { city: "Pune" },
      destination: { city: "Mumbai" },
      departureAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      seatsTotal: 3,
      seatsAvailable: 3,
      expensePerSeat: 450,
      status: "published",
      ...overrides,
    };
  }

  async function seedDriver(uid, status) {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `drivers/${uid}`), { status });
    });
  }

  test("approved drivers can publish rides; pending, rejected and suspended drivers cannot", async () => {
    await seedDriver("driver-approved", "approved");
    await seedDriver("driver-pending", "pending");
    await seedDriver("driver-rejected", "rejected");
    await seedDriver("driver-suspended", "suspended");

    await assertSucceeds(
      setDoc(
        doc(dbFor("driver-approved"), "rides/ride-1"),
        ridePayload({ driverId: "driver-approved" }),
      ),
    );
    await assertFails(
      setDoc(
        doc(dbFor("driver-pending"), "rides/ride-2"),
        ridePayload({ driverId: "driver-pending" }),
      ),
    );
    await assertFails(
      setDoc(
        doc(dbFor("driver-rejected"), "rides/ride-3"),
        ridePayload({ driverId: "driver-rejected" }),
      ),
    );
    await assertFails(
      setDoc(
        doc(dbFor("driver-suspended"), "rides/ride-4"),
        ridePayload({ driverId: "driver-suspended" }),
      ),
    );
    await assertFails(
      setDoc(doc(dbFor("applicant-1"), "rides/ride-5"), ridePayload({ driverId: "applicant-1" })),
    );
    await assertFails(
      setDoc(
        doc(testEnv.unauthenticatedContext().firestore(), "rides/ride-6"),
        ridePayload({ driverId: "driver-approved" }),
      ),
    );
  });

  test("approved drivers can only publish a valid ride for themselves", async () => {
    await seedDriver("driver-approved", "approved");
    const db = dbFor("driver-approved");

    // Another driver's uid, a non-published status, mismatched seat counts,
    // a past departure, negative fare, extra keys and too many seats fail.
    await assertFails(
      setDoc(doc(db, "rides/ride-1"), ridePayload({ driverId: "someone-else" })),
    );
    await assertFails(
      setDoc(doc(db, "rides/ride-2"), ridePayload({ driverId: "driver-approved", status: "cancelled" })),
    );
    await assertFails(
      setDoc(
        doc(db, "rides/ride-3"),
        ridePayload({ driverId: "driver-approved", seatsAvailable: 2 }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "rides/ride-4"),
        ridePayload({ driverId: "driver-approved", departureAt: new Date(Date.now() - 60_000) }),
      ),
    );
    await assertFails(
      setDoc(doc(db, "rides/ride-5"), ridePayload({ driverId: "driver-approved", expensePerSeat: -1 })),
    );
    await assertFails(
      setDoc(doc(db, "rides/ride-6"), ridePayload({ driverId: "driver-approved", extra: true })),
    );
    await assertFails(
      setDoc(
        doc(db, "rides/ride-7"),
        ridePayload({ driverId: "driver-approved", seatsTotal: 9, seatsAvailable: 9 }),
      ),
    );
  });

  test("a suspended member (isActive false) cannot publish a ride; admin can suspend", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "drivers/driver-suspended"), { status: "approved" });
      await setDoc(doc(ctx.firestore(), "users/driver-suspended"), {
        role: "driver",
        isActive: false,
      });
      await setDoc(doc(ctx.firestore(), "drivers/driver-active"), { status: "approved" });
      await setDoc(doc(ctx.firestore(), "users/driver-active"), {
        role: "driver",
        isActive: true,
      });
    });
    await assertFails(
      setDoc(
        doc(dbFor("driver-suspended"), "rides/ride-suspended"),
        ridePayload({ driverId: "driver-suspended" }),
      ),
    );
    await assertSucceeds(
      setDoc(
        doc(dbFor("driver-active"), "rides/ride-active"),
        ridePayload({ driverId: "driver-active" }),
      ),
    );
    await assertSucceeds(
      updateDoc(doc(dbFor("admin-1", { admin: true }), "users/driver-active"), {
        isActive: false,
        suspensionReason: "Safety review",
      }),
    );
    await assertFails(
      setDoc(
        doc(dbFor("driver-active"), "rides/ride-after-suspend"),
        ridePayload({ driverId: "driver-active" }),
      ),
    );
    await assertFails(
      updateDoc(doc(dbFor("driver-active"), "users/driver-active"), { isActive: true }),
    );
  });

  test("ride host name, vehicle summary and note are accepted only as bounded strings", async () => {
    await seedDriver("driver-approved", "approved");
    const db = dbFor("driver-approved");
    await assertSucceeds(
      setDoc(
        doc(db, "rides/ride-with-note"),
        ridePayload({
          driverId: "driver-approved",
          driverName: "Asha",
          vehicleSummary: "SUV · Maruti Suzuki Ertiga · MH12AB1234",
          origin: { city: "Pune", name: "Pune, Maharashtra", latitude: 18.5204, longitude: 73.8567 },
          notes: "Pickup near the station",
        }),
      ),
    );
    await assertFails(
      setDoc(doc(db, "rides/ride-note-too-long"), ridePayload({ driverId: "driver-approved", notes: "x".repeat(301) })),
    );
    await assertFails(
      setDoc(doc(db, "rides/ride-note-empty"), ridePayload({ driverId: "driver-approved", notes: "" })),
    );
    await assertFails(
      setDoc(doc(db, "rides/ride-note-type"), ridePayload({ driverId: "driver-approved", notes: 42 })),
    );
    await assertFails(
      setDoc(doc(db, "rides/ride-summary-too-long"), ridePayload({ driverId: "driver-approved", vehicleSummary: "x".repeat(161) })),
    );
    await assertFails(
      setDoc(doc(db, "rides/ride-name-empty"), ridePayload({ driverId: "driver-approved", driverName: "" })),
    );
  });

  test("host verification snapshot is optional and only the literal true is accepted", async () => {
    await seedDriver("driver-approved", "approved");
    const db = dbFor("driver-approved");
    await assertSucceeds(
      setDoc(
        doc(db, "rides/ride-verified"),
        ridePayload({ driverId: "driver-approved", driverVerified: true }),
      ),
    );
    await assertSucceeds(
      setDoc(doc(db, "rides/ride-legacy"), ridePayload({ driverId: "driver-approved" })),
    );
    await assertFails(
      setDoc(
        doc(db, "rides/ride-verified-false"),
        ridePayload({ driverId: "driver-approved", driverVerified: false }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "rides/ride-verified-string"),
        ridePayload({ driverId: "driver-approved", driverVerified: "yes" }),
      ),
    );
  });

  test("rides are readable only when signed in and editable only by admins", async () => {
    await seedDriver("driver-approved", "approved");
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), "rides/ride-1"),
        ridePayload({ driverId: "driver-approved", departureAt: new Date(Date.now() + 86_400_000) }),
      );
    });

    const driverDb = dbFor("driver-approved");
    await assertSucceeds(getDoc(doc(driverDb, "rides/ride-1")));
    await assertFails(updateDoc(doc(driverDb, "rides/ride-1"), { seatsAvailable: 2 }));
    await assertFails(deleteDoc(doc(driverDb, "rides/ride-1")));
    await assertSucceeds(
      updateDoc(doc(dbFor("admin-1", { admin: true }), "rides/ride-1"), { seatsAvailable: 2 }),
    );
    await assertSucceeds(getDoc(doc(dbFor("rider-1"), "rides/ride-1")));
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), "rides/ride-1")));

    // Admins can still create rides directly (Cloud Functions use the Admin SDK).
    await assertSucceeds(
      setDoc(doc(dbFor("admin-1", { admin: true }), "rides/ride-2"), { driverId: "driver-1" }),
    );
  });

  test("bookings are readable by their rider but writable only by admin", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "bookings/booking-1"), {
        rideId: "ride-1",
        riderId: "rider-1",
      });
    });
    await assertSucceeds(getDoc(doc(dbFor("rider-1"), "bookings/booking-1")));
    await assertFails(getDoc(doc(dbFor("rider-2"), "bookings/booking-1")));
    await assertFails(
      setDoc(doc(dbFor("rider-1"), "bookings/booking-2"), {
        rideId: "ride-1",
        riderId: "rider-1",
      }),
    );
  });

  test("join requests are readable by their rider, host and admins but never client writable", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "joinRequests/ride-1__rider-1"), {
        rideId: "ride-1",
        driverId: "driver-1",
        riderId: "rider-1",
        status: "pending",
      });
    });
    await assertSucceeds(getDoc(doc(dbFor("rider-1"), "joinRequests/ride-1__rider-1")));
    await assertSucceeds(getDoc(doc(dbFor("driver-1"), "joinRequests/ride-1__rider-1")));
    await assertSucceeds(
      getDoc(doc(dbFor("admin-1", { admin: true }), "joinRequests/ride-1__rider-1")),
    );
    await assertFails(getDoc(doc(dbFor("rider-2"), "joinRequests/ride-1__rider-1")));
    await assertFails(
      getDoc(doc(testEnv.unauthenticatedContext().firestore(), "joinRequests/ride-1__rider-1")),
    );

    // A member cannot create a request for themselves, for someone else, or
    // accept their own request: every write goes through the Cloud Functions.
    const rider = dbFor("rider-1");
    await assertFails(
      setDoc(doc(rider, "joinRequests/ride-2__rider-1"), {
        rideId: "ride-2",
        driverId: "driver-1",
        riderId: "rider-1",
        status: "pending",
      }),
    );
    await assertFails(
      setDoc(doc(rider, "joinRequests/ride-2__rider-2"), {
        rideId: "ride-2",
        driverId: "driver-1",
        riderId: "rider-2",
        status: "pending",
      }),
    );
    await assertFails(
      updateDoc(doc(rider, "joinRequests/ride-1__rider-1"), { status: "accepted" }),
    );
    const host = dbFor("driver-1");
    await assertFails(
      updateDoc(doc(host, "joinRequests/ride-1__rider-1"), { status: "accepted" }),
    );
    await assertFails(deleteDoc(doc(host, "joinRequests/ride-1__rider-1")));
    await assertFails(
      setDoc(doc(dbFor("admin-1", { admin: true }), "joinRequests/ride-2__rider-1"), {
        rideId: "ride-2",
        riderId: "rider-1",
      }),
    );
  });

  test("rides are read-only to clients after publishing: the host cannot change status or seats directly", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "rides/lifecycle-1"), {
        driverId: "driver-approved",
        status: "published",
        seatsTotal: 3,
        seatsAvailable: 3,
      });
    });
    const host = dbFor("driver-approved");
    for (const patch of [
      { status: "cancelled" },
      { status: "in_progress" },
      { status: "completed" },
      { seatsAvailable: 1 },
    ]) {
      await assertFails(updateDoc(doc(host, "rides/lifecycle-1"), patch));
    }
    await assertFails(deleteDoc(doc(host, "rides/lifecycle-1")));
    // An admin (and the updateRideStatus Cloud Function via Admin SDK) may change it.
    await assertSucceeds(
      updateDoc(doc(dbFor("admin-1", { admin: true }), "rides/lifecycle-1"), {
        status: "cancelled",
      }),
    );
  });

  test("ratings, summaries and ride reviews are signed-in readable and never client writable", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "memberRatings/ride-1__rider-1__driver-1"), {
        rideId: "ride-1",
        raterId: "rider-1",
        targetId: "driver-1",
        rating: 5,
      });
      await setDoc(doc(ctx.firestore(), "ratingSummaries/driver-1"), {
        ratingSum: 5,
        ratingsCount: 1,
        averageRating: 5,
      });
      await setDoc(doc(ctx.firestore(), "rideReviews/ride-1__rider-1"), {
        rideId: "ride-1",
        authorId: "rider-1",
        rating: 4,
      });
    });
    await assertSucceeds(
      getDoc(doc(dbFor("rider-2"), "memberRatings/ride-1__rider-1__driver-1")),
    );
    await assertSucceeds(getDoc(doc(dbFor("rider-2"), "ratingSummaries/driver-1")));
    await assertSucceeds(getDoc(doc(dbFor("rider-2"), "rideReviews/ride-1__rider-1")));
    await assertFails(
      getDoc(doc(testEnv.unauthenticatedContext().firestore(), "ratingSummaries/driver-1")),
    );

    const rider = dbFor("rider-1");
    await assertFails(
      setDoc(doc(rider, "memberRatings/ride-1__rider-1__driver-1"), {
        rating: 1,
        targetId: "driver-1",
      }),
    );
    await assertFails(
      setDoc(doc(rider, "memberRatings/ride-2__rider-1__driver-1"), {
        rating: 5,
        targetId: "driver-1",
      }),
    );
    await assertFails(
      setDoc(doc(rider, "ratingSummaries/driver-1"), { ratingSum: 99, ratingsCount: 99 }),
    );
    await assertFails(
      updateDoc(doc(rider, "ratingSummaries/driver-1"), { averageRating: 1 }),
    );
    await assertFails(
      setDoc(doc(rider, "rideReviews/ride-2__rider-1"), { rideId: "ride-2", rating: 5 }),
    );
    await assertFails(deleteDoc(doc(rider, "rideReviews/ride-1__rider-1")));
    await assertFails(
      setDoc(doc(dbFor("admin-1", { admin: true }), "ratingSummaries/driver-1"), {
        ratingsCount: 0,
      }),
    );
  });

  test("reports are private to the reporter and admins; blocks to the blocker and admins", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "reports/rider-1__rider-2"), {
        reporterId: "rider-1",
        reportedId: "rider-2",
        category: "harassment",
        status: "open",
      });
      await setDoc(doc(ctx.firestore(), "blocks/blocker-1__blocked-1"), {
        blockerId: "blocker-1",
        blockedId: "blocked-1",
      });
    });

    await assertSucceeds(getDoc(doc(dbFor("rider-1"), "reports/rider-1__rider-2")));
    await assertSucceeds(
      getDoc(doc(dbFor("admin-1", { admin: true }), "reports/rider-1__rider-2")),
    );
    await assertFails(getDoc(doc(dbFor("rider-2"), "reports/rider-1__rider-2")));
    await assertFails(getDoc(doc(dbFor("rider-3"), "reports/rider-1__rider-2")));
    await assertFails(
      getDoc(doc(testEnv.unauthenticatedContext().firestore(), "reports/rider-1__rider-2")),
    );
    await assertFails(
      setDoc(doc(dbFor("rider-1"), "reports/rider-1__rider-3"), {
        reporterId: "rider-1",
        reportedId: "rider-3",
        status: "resolved",
      }),
    );
    await assertFails(
      updateDoc(doc(dbFor("rider-1"), "reports/rider-1__rider-2"), { status: "dismissed" }),
    );
    await assertFails(
      setDoc(doc(dbFor("admin-1", { admin: true }), "reports/rider-1__rider-3"), {
        reporterId: "rider-1",
        reportedId: "rider-3",
      }),
    );

    await assertSucceeds(getDoc(doc(dbFor("blocker-1"), "blocks/blocker-1__blocked-1")));
    await assertSucceeds(
      getDoc(doc(dbFor("admin-1", { admin: true }), "blocks/blocker-1__blocked-1")),
    );
    await assertFails(getDoc(doc(dbFor("blocked-1"), "blocks/blocker-1__blocked-1")));
    await assertFails(getDoc(doc(dbFor("rider-3"), "blocks/blocker-1__blocked-1")));
    await assertFails(
      setDoc(doc(dbFor("blocker-1"), "blocks/blocker-1__rider-3"), {
        blockerId: "blocker-1",
        blockedId: "rider-3",
      }),
    );
    await assertFails(deleteDoc(doc(dbFor("blocker-1"), "blocks/blocker-1__blocked-1")));
  });

  test("otpSessions are never client accessible and auditLogs are admin-read only", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "otpSessions/session-1"), {
        phoneHash: "hash",
      });
      await setDoc(doc(ctx.firestore(), "auditLogs/log-1"), {
        action: "approve",
      });
    });
    await assertFails(getDoc(doc(dbFor("admin-1", { admin: true }), "otpSessions/session-1")));
    await assertFails(
      setDoc(doc(dbFor("admin-1", { admin: true }), "otpSessions/session-2"), {
        phoneHash: "hash",
      }),
    );
    await assertSucceeds(getDoc(doc(dbFor("admin-1", { admin: true }), "auditLogs/log-1")));
    await assertFails(getDoc(doc(dbFor("rider-1"), "auditLogs/log-1")));
    await assertFails(
      setDoc(doc(dbFor("admin-1", { admin: true }), "auditLogs/log-2"), {
        action: "x",
      }),
    );
  });

  test("phoneIndex is never client accessible", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "phoneIndex/key-1"), {
        uid: "u_1",
        phone: "+919876543210",
      });
    });
    await assertFails(getDoc(doc(dbFor("admin-1", { admin: true }), "phoneIndex/key-1")));
    await assertFails(setDoc(doc(dbFor("rider-1"), "phoneIndex/key-2"), { uid: "u_2" }));
  });

  test("unknown collections are denied by default", async () => {
    await assertFails(setDoc(doc(dbFor("rider-1"), "anything/doc-1"), { a: 1 }));
    await assertFails(getDoc(doc(dbFor("rider-1"), "anything/doc-1")));
    await assertFails(addDoc(collection(dbFor("rider-1"), "anything"), { a: 1 }));
  });
});
