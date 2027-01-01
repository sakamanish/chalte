# CHALTE — Complete end-to-end application testing (Phase 9)

Date: 2027-01-01. Environment: local macOS developer machine, Firebase Emulator Suite (`--project demo-chalte`, never a deployed project), Expo web dev server (browser pane at 127.0.0.1:8081), admin Next.js dev server (127.0.0.1:3002) with `FIREBASE_USE_EMULATORS=true`.

No production or deployed Firebase data was read or written. All test accounts and data are local emulator fixtures created by `firebase/scripts/seed-e2e-emulator.mjs`, which refuses to run unless the project id starts with `demo-` and all emulator hosts are set.

## Developer Login (test accounts)

- `apps/app/src/lib/devLogin.ts` — gate: enabled only when `__DEV__`, not a production build, and both `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=true` and `EXPO_PUBLIC_DEV_LOGIN=true`. Also lists the seeded test account emails (no passwords).
- `apps/app/src/lib/firebase.ts` — in emulator mode connects Auth (9099), Firestore (8080), Functions (5001) and Storage (9199) to `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST` (default `127.0.0.1`).
- `apps/app/src/features/auth/devLoginService.ts` — email/password sign-in against the Auth emulator with friendly errors.
- `apps/app/src/app/dev-login.tsx` — "TEST SESSION · NOT PRODUCTION" banner, quick-fill buttons per seeded role (Rider, Host / driver, Rider 2, Verified driver, Suspended user, Blocker, Admin), email/password fields, submit. The fixture password comes from `EXPO_PUBLIC_DEV_LOGIN_PASSWORD`; it is never in source.
- `apps/app/src/app/welcome.tsx` — "Developer login (test accounts)" button, only when the gate is on.

Enabling: start the emulators, run `node firebase/scripts/seed-e2e-emulator.mjs` with `FIREBASE_PROJECT_ID=demo-chalte` and the three emulator host variables set, then start Expo with the `EXPO_PUBLIC_*` values listed in `apps/app/.env.example`. Disabling: unset `EXPO_PUBLIC_DEV_LOGIN` and/or `EXPO_PUBLIC_USE_FIREBASE_EMULATORS`; production exports never include the button because `__DEV__` is false.

## What was tested in this run

| # | Test | Result |
|---|---|---|
| 1 | Welcome screen shows the Developer Login entry (390 px) | Passed |
| 2 | Developer Login → Rider quick-fill → Sign in → lands on Home as "Riya" | Passed (emulator Auth) |
| 3 | Home search: From Pune, To Mumbai, date Sun 3 Jan → Search Rides | Passed: 2 results (`e2e-ride-pune-mumbai`, `e2e-ride-pune-mumbai-nocoords`); the Delhi→Jaipur ride was correctly excluded |
| 4 | Ride details opened from the result card | Passed: route, host, vehicle, seats, contribution and notes matched the seeded Firestore record |
| 5 | Request to Join (1 seat, ₹450) via `createJoinRequest` callable | Passed: request shown as Pending, "Cancel request" available |
| 6 | Ride details before any request exists for a rider | Failed first, then fixed (see BUG-E2E-1) and re-checked: join panel renders with no error banner |
| 7 | Admin sign-in with the seeded admin account against the emulator | Passed; Overview showed 7 members, 2 verified drivers, 1 pending verification, 3 published rides, 1 pending join request, 1 open report |
| 8 | Admin `/drivers` at 1280 px | Passed: pending application from Rohan Rider with licence/vehicle details, 2 approved |
| 9 | Admin `/reports` at 390 px | Page loaded with filters and "No-show" label; my assertion used the raw value `no_show`, so the step itself is marked failed for a wrong selector, not a page defect |

## Bugs found

- **BUG-E2E-1 (fixed)** — `apps/app/src/features/bookings/joinRequestService.ts`: `fetchJoinRequest` did `getDoc` on the deterministic request id; for a rider with no request the document is missing, the rules evaluate `resource.data` on null and deny, so every non-host ride page showed "Couldn't check your request — You don't have access to these requests." Replaced with a rider/ride equality query (allowed by the rules, returns zero rows). Re-verified in the browser: the "Request to join" panel now appears.

## Not tested in this run

- Publish Ride flow (device GPS, place search, route preview, editing before publish) — home geocoding provider is dev-only and needs network access to OSM/Nominatim.
- Host accepting/rejecting/cancelling requests, capacity enforcement, ride start/complete/cancel from the app.
- Activity tabs, profile edit, trust flows (rating, review, report, block, unblock), driver verification upload from the app.
- Admin moderation writes (approve/reject driver, suspend member, resolve report, cancel ride, audit-log entries) and the admin `/members`, `/rides`, `/join-requests`, `/audit-logs` pages with data.
- Cross-app state changes (host action reflected in the rider's Activity tab, admin action reflected in the app).
- Native builds (iOS/Android) — no simulator or device was used.
- Widths 430, 768, 1440 px were not checked; tested at 390 px (app, admin reports) and 1280 px (admin drivers).

Known environment limitations during this run: the browser tool reported Next.js HMR websocket errors and "not interactive" on the admin dev server under the 127.0.0.1 preview host; sign-in (server action) and page rendering still worked, so client-side admin form actions were not exercised through the browser check.
