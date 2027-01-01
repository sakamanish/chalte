import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildRidePayload,
  dayBounds,
  filterRidesForSearch,
  isRideAvailable,
  localIsoDate,
} from "../../apps/app/src/features/rides/rideCore.ts";

const NOW = new Date(2027, 0, 1, 9, 0, 0);

function ride(id, overrides = {}) {
  return {
    id,
    driverId: "driver-1",
    driverName: "Asha Patil",
    driverVerified: true,
    vehicleSummary: "Sedan · Honda City · MH 12 AB 1234",
    origin: { city: "Pune", name: "Pune, Maharashtra", address: "Pune, Maharashtra" },
    destination: { city: "Mumbai", name: "Mumbai, Maharashtra", address: "Mumbai, Maharashtra" },
    departureAt: new Date(2027, 0, 1, 10, 0, 0),
    seatsTotal: 3,
    seatsAvailable: 3,
    expensePerSeat: 250,
    status: "published",
    ...overrides,
  };
}

const SEARCH = { from: "Pune", to: "Mumbai", date: "2027-01-01", seats: 1 };

test("search returns available published rides sorted by departure time", () => {
  const rides = [
    ride("late", { departureAt: new Date(2027, 0, 1, 18, 0, 0) }),
    ride("early", { departureAt: new Date(2027, 0, 1, 10, 0, 0) }),
    ride("mid", { departureAt: new Date(2027, 0, 1, 13, 30, 0) }),
  ];
  const result = filterRidesForSearch(rides, SEARCH, NOW);
  assert.deepEqual(
    result.map((r) => r.id),
    ["early", "mid", "late"],
  );
});

test("search hides cancelled, completed, full, past and under-seated rides", () => {
  const rides = [
    ride("ok"),
    ride("cancelled", { status: "cancelled" }),
    ride("completed", { status: "completed" }),
    ride("full", { seatsAvailable: 0 }),
    ride("past-today", { departureAt: new Date(2027, 0, 1, 8, 0, 0) }),
    ride("two-seats", { seatsAvailable: 2 }),
  ];
  assert.deepEqual(
    filterRidesForSearch(rides, SEARCH, NOW).map((r) => r.id),
    ["ok", "two-seats"],
  );
  assert.deepEqual(
    filterRidesForSearch(rides, { ...SEARCH, seats: 2 }, NOW).map((r) => r.id),
    ["ok", "two-seats"],
  );
  assert.deepEqual(
    filterRidesForSearch(rides, { ...SEARCH, seats: 3 }, NOW).map((r) => r.id),
    ["ok"],
  );
});

test("changing the date or locations changes which rides match", () => {
  const rides = [
    ride("today", { departureAt: new Date(2027, 0, 1, 10, 0, 0) }),
    ride("tomorrow", { departureAt: new Date(2027, 0, 2, 10, 0, 0) }),
    ride("other-destination", {
      destination: { city: "Nashik", name: "Nashik, Maharashtra", address: "Nashik, Maharashtra" },
    }),
    ride("from-shivajinagar", {
      origin: { city: "Pune", name: "Shivajinagar, Pune", address: "Shivajinagar, Pune" },
    }),
  ];
  const ids = (search) => filterRidesForSearch(rides, search, NOW).map((r) => r.id);
  assert.deepEqual(ids(SEARCH), ["today", "from-shivajinagar"]);
  assert.deepEqual(ids({ ...SEARCH, date: "2027-01-02" }), ["tomorrow"]);
  assert.deepEqual(ids({ ...SEARCH, from: "Shivajinagar" }), ["from-shivajinagar"]);
  assert.deepEqual(ids({ ...SEARCH, to: "Nashik" }), ["other-destination"]);
  assert.deepEqual(ids({ ...SEARCH, date: "2027-01-03" }), []);
});

test("isRideAvailable enforces status, future departure and free seats", () => {
  assert.equal(isRideAvailable(ride("ok"), NOW), true);
  assert.equal(isRideAvailable(ride("departing-now", { departureAt: NOW }), NOW), false);
  assert.equal(isRideAvailable(ride("cancelled", { status: "cancelled" }), NOW), false);
  assert.equal(isRideAvailable(ride("completed", { status: "completed" }), NOW), false);
  assert.equal(isRideAvailable(ride("full", { seatsAvailable: 0 }), NOW), false);
  assert.equal(
    isRideAvailable(ride("invalid", { departureAt: new Date(Number.NaN) }), NOW),
    false,
  );
});

test("day bounds cover the chosen local calendar day only", () => {
  const bounds = dayBounds("2027-01-01");
  assert.equal(localIsoDate(bounds.start), "2027-01-01");
  assert.equal(localIsoDate(bounds.end), "2027-01-02");
  assert.equal(bounds.start.getHours(), 0);
  assert.equal(bounds.end.getHours(), 0);
  assert.equal(dayBounds("not-a-date"), null);
});

test("published ride payload records the host verification snapshot", () => {
  const place = (name, latitude) => ({
    id: `osm:node:${latitude}`,
    name,
    address: name,
    latitude,
    longitude: 73.85,
    source: "search",
  });
  const payload = buildRidePayload({
    uid: "driver-1",
    driverName: "Asha Patil",
    draft: {
      origin: place("Pune, Maharashtra", 18.52),
      destination: place("Mumbai, Maharashtra", 19.07),
      vehicle: {
        type: "Sedan",
        make: "Honda",
        model: "City",
        registrationNumber: "MH 12 AB 1234",
      },
      date: "2027-01-01",
      time: "10:00",
      seats: 3,
      contribution: 250,
      notes: "",
    },
  });
  assert.equal(payload.driverVerified, true);
  assert.equal(payload.origin.city, "Pune");
  assert.equal(payload.destination.city, "Mumbai");
  assert.equal(payload.status, "published");
});
