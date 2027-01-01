#!/usr/bin/env node
// Seeds dedicated QA accounts and sample data into the LOCAL Firebase emulators only.
// Refuses to run unless all emulator hosts are set and the project id starts with "demo-".
// Usage: node firebase/scripts/seed-e2e-emulator.mjs
// The seeded password is an emulator-only fixture and is never valid against a deployed project.

import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
const required = [
  "FIRESTORE_EMULATOR_HOST",
  "FIREBASE_AUTH_EMULATOR_HOST",
  "FIREBASE_STORAGE_EMULATOR_HOST",
];

if (!projectId || !projectId.startsWith("demo-") || required.some((name) => !process.env[name])) {
  console.error(
    "Refusing to seed: set FIREBASE_PROJECT_ID=demo-chalte and the FIRESTORE/FIREBASE_AUTH/FIREBASE_STORAGE emulator host variables.",
  );
  process.exit(1);
}

const app = initializeApp({ projectId });
const auth = getAuth(app);
const db = getFirestore(app);

const PASSWORD = "chalte-test-password";
const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();

const accounts = [
  { key: "rider", email: "rider@chalte.test", name: "Riya Rider", phone: "+919800000001", gender: "female" },
  { key: "host", email: "host@chalte.test", name: "Harish Host", phone: "+919800000002", gender: "male" },
  { key: "rider2", email: "rider2@chalte.test", name: "Rohan Rider", phone: "+919800000003", gender: "male" },
  { key: "driver", email: "driver@chalte.test", name: "Deepa Driver", phone: "+919800000004", gender: "female" },
  { key: "suspended", email: "suspended@chalte.test", name: "Sana Suspended", phone: "+919800000005", gender: "female" },
  { key: "admin", email: "admin@chalte.test", name: "Aarav Admin", phone: "+919800000006", gender: "male" },
  { key: "blocker", email: "blocker@chalte.test", name: "Bina Blocker", phone: "+919800000007", gender: "female" },
];

const seeded = {};

async function ensureAccount(account) {
  let user;
  try {
    user = await auth.getUserByEmail(account.email);
  } catch {
    user = await auth.createUser({
      email: account.email,
      password: PASSWORD,
      emailVerified: true,
      displayName: account.name,
      phoneNumber: account.phone,
    });
  }
  await auth.setCustomUserClaims(user.uid, account.key === "admin" ? { admin: true } : {});
  return user;
}

for (const account of accounts) {
  const user = await ensureAccount(account);
  seeded[account.key] = user.uid;
  await db.collection("users").doc(user.uid).set({
    phone: account.phone,
    name: account.name,
    gender: account.gender,
    email: account.email,
    role: account.key === "host" || account.key === "driver" ? "driver" : "rider",
    isActive: account.key !== "suspended",
    createdAt: Timestamp.fromMillis(now - 30 * DAY),
    updatedAt: Timestamp.fromMillis(now),
  });
}

function place(id, name, address, city, latitude, longitude) {
  return { id, name, address, city, latitude, longitude, source: "search" };
}

function rideDoc({ driverId, driverName, vehicleSummary, origin, destination, seats, expense, notes }) {
  return {
    driverId,
    driverName,
    driverVerified: true,
    vehicleSummary,
    origin,
    destination,
    departureAt: Timestamp.fromMillis(now + 2 * DAY),
    seatsTotal: seats,
    seatsAvailable: seats,
    expensePerSeat: expense,
    ...(notes ? { notes } : {}),
    status: "published",
    createdAt: Timestamp.fromMillis(now - DAY),
    updatedAt: Timestamp.fromMillis(now - DAY),
  };
}

const rides = [
  [
    "e2e-ride-pune-mumbai",
    rideDoc({
      driverId: seeded.host,
      driverName: "Harish Host",
      vehicleSummary: "Maruti Swift · MH12AB1234",
      origin: place("e2e:pune-station", "Pune Railway Station, Pune", "Pune Railway Station, Pune, Maharashtra", "Pune", 18.5289, 73.8744),
      destination: place("e2e:mumbai-central", "Mumbai Central, Mumbai", "Mumbai Central, Mumbai, Maharashtra", "Mumbai", 18.9696, 72.8194),
      seats: 3,
      expense: 450,
      notes: "Seeded QA ride: leaves from the station main gate.",
    }),
  ],
  [
    "e2e-ride-delhi-jaipur",
    rideDoc({
      driverId: seeded.host,
      driverName: "Harish Host",
      vehicleSummary: "Hyundai i20 · DL01CD5678",
      origin: place("e2e:delhi-gate", "Delhi Gate, New Delhi", "Delhi Gate, New Delhi", "Delhi", 28.6397, 77.2403),
      destination: place("e2e:jaipur-junction", "Jaipur Junction, Jaipur", "Jaipur Junction, Jaipur, Rajasthan", "Jaipur", 26.9196, 75.7878),
      seats: 2,
      expense: 300,
    }),
  ],
  [
    "e2e-ride-pune-mumbai-nocoords",
    {
      ...rideDoc({
        driverId: seeded.host,
        driverName: "Harish Host",
        vehicleSummary: "Honda Activa · MH14XY9012",
        origin: { id: "e2e:pune-shivajinagar", name: "Pune Shivajinagar, Pune", address: "Shivajinagar, Pune", city: "Pune", source: "search" },
        destination: { id: "e2e:mumbai-dadar", name: "Mumbai Dadar, Mumbai", address: "Dadar, Mumbai", city: "Mumbai", source: "search" },
        seats: 1,
        expense: 100,
      }),
    },
  ],
];

for (const [id, data] of rides) {
  await db.collection("rides").doc(id).set(data);
}

await db.collection("drivers").doc(seeded.driver).set({
  licenseNumber: "MH1220240001234",
  licenceStoragePath: `verificationDocuments/${seeded.driver}/licence.pdf`,
  vehicle: { make: "Tata", model: "Tiago", registrationNumber: "MH12AB1234", passengerSeats: 3 },
  status: "approved",
  submittedAt: Timestamp.fromMillis(now - 10 * DAY),
  updatedAt: Timestamp.fromMillis(now - 5 * DAY),
  reviewedAt: Timestamp.fromMillis(now - 5 * DAY),
  reviewedBy: seeded.admin,
  reviewNote: "Seeded QA approval.",
});

// Host is also an approved driver so the app's publish flow works for the host account.
await db.collection("drivers").doc(seeded.host).set({
  licenseNumber: "MH1220240005678",
  licenceStoragePath: `verificationDocuments/${seeded.host}/licence.pdf`,
  vehicle: { make: "Maruti", model: "Swift", registrationNumber: "MH12AB1234", passengerSeats: 4 },
  status: "approved",
  submittedAt: Timestamp.fromMillis(now - 12 * DAY),
  updatedAt: Timestamp.fromMillis(now - 6 * DAY),
  reviewedAt: Timestamp.fromMillis(now - 6 * DAY),
  reviewedBy: seeded.admin,
  reviewNote: "Seeded QA approval.",
});

// A pending driver application so the admin verification queue has an item.
await db.collection("drivers").doc(seeded.rider2).set({
  licenseNumber: "MH1220250009876",
  licenceStoragePath: `verificationDocuments/${seeded.rider2}/licence.pdf`,
  vehicle: { make: "Hyundai", model: "i10", registrationNumber: "MH14PQ4321", passengerSeats: 4 },
  status: "pending",
  submittedAt: Timestamp.fromMillis(now - 2 * DAY),
  updatedAt: Timestamp.fromMillis(now - 2 * DAY),
});

await db.collection("reports").doc("e2e-report-open").set({
  reporterId: seeded.rider2,
  reportedId: seeded.host,
  category: "no_show",
  description: "Seeded QA report: host did not arrive at the pickup point.",
  rideId: "e2e-ride-pune-mumbai",
  status: "open",
  createdAt: Timestamp.fromMillis(now - 2 * DAY),
  updatedAt: Timestamp.fromMillis(now - 2 * DAY),
});

await db.collection("blocks").doc(`${seeded.blocker}__${seeded.host}`).set({
  blockerId: seeded.blocker,
  blockedId: seeded.host,
  createdAt: Timestamp.fromMillis(now - DAY),
});

console.log(
  JSON.stringify(
    {
      projectId,
      password: PASSWORD,
      accounts: Object.fromEntries(accounts.map((a) => [a.key, { email: a.email, uid: seeded[a.key] }])),
      rides: rides.map(([id]) => id),
      report: "e2e-report-open",
    },
    null,
    2,
  ),
);
process.exit(0);
