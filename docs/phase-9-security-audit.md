# CHALTE — Phase 9: Security & Production Readiness Audit

Date: 2027-01-01
Audit type: read-only static review of the repository, plus the project's existing automated checks. No application code, Firebase configuration or deployment was changed.

## 1. Scope and method

Reviewed:

- Authentication and OTP: `firebase/functions/src/otp.ts`, `otpCore.ts`, `twofactor.ts`, `apps/app/src/features/auth/`
- Authorization rules: `firebase/firestore.rules`, `firebase/storage.rules`, their emulator tests in `firebase/tests/`
- Cloud Functions: `joinRequests.ts`, `rideLifecycle.ts`, `trust.ts`, `driverAccess.ts`, `index.ts`
- Admin dashboard: `apps/admin/src/lib/admin-auth.ts`, `admin-sign-in.ts`, `firebase-admin.ts`, `moderation.ts`, every `page.tsx`, `actions.ts` and the `api/driver-documents/[driverId]` route
- Client apps: Firestore/Storage access in `apps/app/src`, configuration in `apps/app/app.json`, `packages/firebase`
- Operational surface: `package.json`, `next.config.ts`, `.gitignore`, `.env.example` files, `README.md`, `docs/architecture.md`, `docs/database.md`, `firebase/README.md`

Not reviewed (out of scope): pen-testing, live Firebase console settings, deployed function/rules state, device-level security, deployment scripts that do not exist in the repo.

## 2. Overall verdict

**Not production-ready yet.** No critical vulnerability was found in the repository's own code: the Firestore/Storage rules are deny-by-default, server functions use transactions, secrets are server-side only, and admin controls are consistent. The gaps that block launch are operational and abuse-control related (App Check and OTP abuse throttling, CI, monitoring, production map/search providers), plus one significant gap in how account suspension is enforced.

Finding counts: High 3 · Medium 8 · Low 5 · Informational 1 · Production configuration blockers 5 (section 9).

### Confirmed versus potential

"Confirmed" means the evidence is in the repository's own code or configuration and is true regardless of deployment. "Potential" means it depends on deployment settings, external provider quotas or runtime behaviour that this static audit could not observe. No runtime exploit, load test or live Firebase console check was performed, so severity is judged from code.

| ID | Status | Basis |
|---|---|---|
| H-1 | Confirmed in code; impact potential | No `enforceAppCheck` and no per-caller counter exist in the repo. Actual cost exposure depends on the 2Factor account limits and budget, which are outside the repository. |
| H-2 | Confirmed | `verifyOtp` and the accept/start paths do not read `isActive`. |
| H-3 | Confirmed | No CI configuration in the repository. |
| M-1 | Confirmed in code; race potential | Gate and counter are in separate steps. The interleaving was not reproduced under load. |
| M-2 | Confirmed | Ride schema validation leaves `driverRating`, `stops` and extra `origin`/`destination` keys unchecked. |
| M-3 | Confirmed | `rides` and trust collections are readable by any signed-in user; discovery caps at 200 before filtering. |
| M-4 | Confirmed | Callables have no App Check or rate limit. |
| M-5 | Confirmed | Admin login has no server-side attempt limiter; Firebase quota is external. |
| M-6 | Confirmed | `apps/admin/next.config.ts` sets no headers. |
| M-7 | Confirmed | The named modules have no tests. |
| M-8 | Confirmed | Only development geocoding/routing/tile providers are implemented; production defaults to none. |
| L-1 – L-5 | Confirmed | See each entry. |

## 2a. Phase 9.1 remediation status

- **H-1 — partially resolved.** `sendOtp` now throttles per caller IP: `callerKeyFromHeaders` and `evaluateCallerLimit` in `firebase/functions/src/otpCore.ts` (20 sends per 15-minute window, `resource-exhausted` beyond), held in a per-instance map in `firebase/functions/src/otp.ts`. Because the map lives in one warm instance, the deployed ceiling is `MAX_SENDS_PER_CALLER` per instance; App Check remains unenforced because the app has no App Check SDK or provider keys yet (deployment and client work, not done).
- **H-2 — unresolved, awaiting your decision.** No suspension behaviour was changed: whether a suspended user is blocked at sign-in, and whether a suspended host may accept, start, complete or cancel existing requests and rides, are product decisions (see section 10). The code state is as described in H-2.
- **H-3 — resolved.** `.github/workflows/ci.yml` runs typecheck, lint, Cloud Functions build, the three unit test files, the full build and `npm run test:rules` on pull requests and pushes to `main`, with Java for the emulators. No regression test was added for the caller limiter; its behaviour was exercised against the compiled `otpCore.js`.

## 3. Findings

### High

**H-1 — No App Check and no per-caller throttling on SMS OTP sending (cost/abuse risk)**
- Evidence: no `enforceAppCheck` option or App Check SDK anywhere (`firebase/functions/src/*.ts`, `apps/app`, `packages/firebase`). `sendOtp` (`firebase/functions/src/otp.ts:68`) limits only per phone number: 30 s cooldown, 5 sends per hour per number (`firebase/functions/src/otpCore.ts:5-7,39-67`), keyed by the phone hash (`otpCore.ts:20-22`).
- Impact: an unauthenticated attacker can rotate through many phone numbers and trigger paid SMS to each, or SMS-bomb numbers, with no per-IP/device/caller ceiling and no attestation that the request comes from the app. This is the classic SMS-pumping/toll-fraud pattern.
- Recommendation: enable Firebase App Check (Play Integrity / App Attest / reCAPTCHA Enterprise for web) and enforce it on all callables; add per-caller/IP throttling in front of `sendOtp` (e.g. Cloud Armor/App Check quotas, or a Firestore/Redis counter keyed by IP or device); set budget alerts on the 2Factor account; consider 2Factor/provider-side velocity limits.

**H-2 — Suspension does not stop sign-in or accepting requests**
- Evidence: `verifyOtp` issues a custom token for an existing account without reading `users/{uid}.isActive` (`firebase/functions/src/otp.ts:282-300,365-379`); the only `isActive` checks in the backend are publishing rides (`firebase/functions/src/driverAccess.ts:23`), creating a join request (`firebase/functions/src/joinRequests.ts:101,120` inside `createJoinRequest`).
- Impact: a suspended member can still sign in, browse rides, report/block others, and — as a host — accept pending join requests (`respondToJoinRequest`, `joinRequests.ts:182-235`, does not check `isActive` or the driver-approval status), and as a driver start/complete/cancel existing rides (`rideLifecycle.ts`, ownership check only). Suspension is currently a publishing/requesting restriction only.
- Recommendation: decide the product rule and enforce it uniformly. Minimum: refresh `isActive` inside `respondToJoinRequest` and `updateRideStatus` transactions (reject new accepts/start when suspended), and either block sign-in for suspended accounts in `verifyOtp` or disable the Firebase Auth user from the admin `setMemberSuspended` action (`apps/admin/src/lib/moderation.ts`). Keep "existing accepted requests" readable so riders can still see history.

**H-3 — No CI pipeline; security-critical checks are not automated**
- Evidence: no `.github/` directory or other CI config in the repository; `firebase/tests/firestore.rules.test.mts` and `storage.rules.test.mts` need the Firebase emulators and a local Java runtime (`package.json` `test:rules`); the rules run failed in this workspace until a JRE was put on `PATH`.
- Impact: a rules regression or a failing typecheck/build reaches `main` undetected; rule changes are the main authorization boundary.
- Recommendation: add a GitHub Actions workflow running install, typecheck, lint, build, node tests and `npm run test:rules` (with `actions/setup-java` + Firebase emulators), and make it required for merge.

### Medium

**M-1 — OTP verify attempt limit is checked before the provider call, outside the transaction**
- Evidence: `firebase/functions/src/otp.ts:206-208` gates on the pre-read session; the provider verification runs at `otp.ts:217`; the failed-attempt counter is only committed later in a transaction (`otp.ts:263`). `MAX_VERIFY_ATTEMPTS = 5` (`otpCore.ts:8`).
- Impact: concurrent `verifyOtp` calls with the same session can each pass the pre-gate and reach 2Factor before the counter updates. Provider-side attempt limits mitigate this, but the app's own cap is not strict under concurrency.
- Recommendation: reserve an attempt before calling the provider (transaction that increments attempts and only then verifies), or serialize per session with a lock document; add a unit test for concurrent attempts.

**M-2 — Ride creation accepts unvalidated fields**
- Evidence: `firebase/firestore.rules:62-81` — `isValidRide` validates `driverName`, `driverVerified`, `vehicleSummary`, `notes`, `departureAt`, seats and `expensePerSeat`, and the `city` field of `origin`/`destination`. It does not validate `driverRating` or `stops` (allowed by `hasOnly` at line 62 but never type/size checked — `stops` can even be omitted from `hasAll`), and `origin`/`destination` may carry arbitrary extra keys, so the 1 MiB document limit is the only ceiling on those parts.
- Impact: a driver can store arbitrary-typed or oversized values under their own ride; if a future UI displays `driverRating` from the ride document it would show attacker-controlled data. Today `driverRating` is not rendered by the app (grep finds no use in `apps/app/src`).
- Recommendation: validate `driverRating` as a number 0–5 (or remove it from the client-writable schema), `stops` as a bounded list of strings, and restrict `origin`/`destination` to their known keys. Prefer server-derived rating snapshots.

**M-3 — Ride listing is open to every signed-in user, and discovery caps before filtering**
- Evidence: `firebase/firestore.rules:186` — `rides` `allow read: if isSignedIn()`; the same applies to `memberRatings` (`:232`), `ratingSummaries` (`:237`) and `rideReviews` (`:242`); `apps/app/src/features/rides/rideRepository.ts:30,85-102` — `DISCOVERY_LIMIT = 200`, query capped at 200 by `departureAt` for the day and only then filtered by origin/destination in memory.
- Impact: (a) any signed-in account can enumerate all rides, ratings and reviews (including every member's rating history); (b) on days with more than 200 departures, matching rides beyond the cap silently disappear from search.
- Recommendation: decide whether ride documents should expose full details to non-participants (e.g. split a public summary from contact/vehicle details, or restrict to same-city or participants); move filtering into the query or paginate.

**M-4 — No throttling on non-OTP callables**
- Evidence: `createJoinRequest` (`joinRequests.ts:74`), `cancelJoinRequest` (`:156`), `respondToJoinRequest` (`:182`), `updateRideStatus` (`rideLifecycle.ts`), `reportMember`/`blockMember`/`submitMemberRating` (`trust.ts`) have no rate limit or App Check. Abuse is bounded by deterministic document IDs and transactions (one report/block/rating per pair, one request per route per rider), but calls still cost invocations and reads.
- Recommendation: App Check enforcement plus a light per-uid limiter for report/block/rating actions.

**M-5 — Admin sign-in has no server-side attempt limiter**
- Evidence: `apps/admin/src/app/login/actions.ts` calls `signInAdminWithPassword` (`apps/admin/src/lib/admin-sign-in.ts`) directly on every submit; no counter, lockout or delay in the repo; relies on Firebase Identity Toolkit quotas.
- Impact: password guessing against admin accounts is limited only by Google's default quotas.
- Recommendation: add a small failure counter keyed by email/IP in the admin server (or Firestore) with backoff, and consider restricting admin sign-in to Google SSO or Requiring a second factor for admin accounts (note: Firebase email/password alone is single-factor).

**M-6 — No HTTP security headers on the admin app**
- Evidence: `apps/admin/next.config.ts` sets no `headers()` (no CSP, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy`, `Permissions-Policy`, HSTS). Next.js supplies some defaults (`X-Content-Type-Options`, etc.), not a CSP. `allowedDevOrigins` is set for dev tooling; confirm it is harmless in production.
- Recommendation: add a conservative CSP (Next requires nonces for inline scripts if strict), `frame-ancestors 'none'`, HSTS, and a `Referrer-Policy: strict-origin-when-cross-origin`; verify the login flow with the browser afterwards.

**M-7 — Test coverage gaps in backend decision logic**
- Evidence: `firebase/tests/` contains rules tests (`firestore.rules.test.mts`, `storage.rules.test.mts` — 42 tests, passing) and unit tests for `ride-search`, `upload-core` and `twofactor` (20 tests, passing). There are no tests for `otpCore.ts` (`evaluateSendLimit`, `evaluateVerifyGate`, `recordFailedAttempt`), `joinRequestsCore.ts`, `rideLifecycleCore.ts`, `trustCore.ts`, or the admin moderation functions in `apps/admin/src/lib/moderation.ts`.
- Impact: seat-availability concurrency, duplicate accept/reject, rating eligibility, suspension and report-transition rules are implemented but not regression-tested. The requested categories "authorization failures, concurrent requests, seat availability, ride cancellation, suspended accounts" are only partly covered (rules-level authorization and suspension-of-publishing are covered).
- Recommendation: add pure-function tests for the `*Core.ts` modules (they are written to be testable without Firebase) and transaction tests with the Firestore emulator for accept/cancel/rating/report moderation.

**M-8 — Production map/search providers are development-only**
- Evidence: `apps/app/src/features/location/geocoding.ts` uses public Nominatim with a 1 req/s client-side limiter; OSM raster tiles are used through MapLibre (`apps/app/src/components/map/`); README/docs state these are development configurations.
- Impact: Nominatim's usage policy forbids autocomplete/typeahead; OSM tile servers are not a production CDN. Live search may be rate-limited or blocked at launch volume.
- Recommendation: configure a production geocoding/autocomplete provider behind the existing `GeocodingProvider` interface and a tile host or self-hosted tiles before launch; keep OSM/Nominatim for dev only.

### Low

**L-1 — OTP session/rate-limit documents have no TTL cleanup**
- `otpSessions` and `phoneIndex` (`firebase/functions/src/otp.ts`) grow by one document per phone number attempted; no Firestore TTL policy is configured in `firebase/firebase.json` / `firestore.indexes.json`. Recommendation: add a TTL field and `firestore` TTL policy, or periodic cleanup.

**L-2 — No error monitoring or structured logging**
- No Sentry or equivalent in `apps/app`, `apps/admin`, or functions (grep found none); failures are `console.error` (`apps/admin/src/lib/moderation.ts:59` and others). Recommendation: add error reporting (with PII redaction — never include phone numbers or OTPs) for production.

**L-3 — Suspended driver's existing rides remain operable by the driver**
- `updateRideStatus` (`firebase/functions/src/rideLifecycle.ts`) checks ownership and state, not `isActive`. Consistent with "leave existing rides untouched", but the product should state whether a suspended driver may still start/complete/cancel. See H-2.

**L-4 — Retention of verification documents**
- `firebase/storage.rules:38-44` lets the owner upload and the owner or an admin read verification documents, with client delete denied; there is no retention/cleanup workflow in the repo (the Admin SDK bypasses Storage rules, so cleanup would have to come from an admin action or scheduled function). Recommendation: define a retention period and automated deletion for rejected/old documents (privacy compliance).

**L-5 — `firestore-debug.log` present at repo root and in `firebase/`**
- Untracked (`git ls-files` shows none; `*.log` is ignored) — local emulator output only. No action needed beyond not committing.

## 4. Controls verified as sound

- **Secrets:** no API keys, private keys or service-account JSON in tracked files (pattern scan of `git grep` across the repo, excluding lockfile and docs); `.env*` is ignored; `.env.example` files contain placeholders only. The 2Factor API key is a functions secret, never returned to clients, and tests assert provider errors do not leak it (`firebase/tests/twofactor.test.mjs:71,88`).
- **OTP flow:** server-side session document holds the provider session; client cannot supply session id or success flag (`otp.ts:175-177`); 5-minute TTL; single-use marked in the verifying transaction (`otp.ts:304-309`); code and phone validated by pattern; sessions are keyed by a SHA-256 hash of the phone (`otpCore.ts:20-22`).
- **Firestore rules:** deny by default; users can only read/update their own profile and cannot change `role`, `isActive` or phone after creation (`firestore.rules:106-131`); drivers cannot self-approve (owner create limited to application fields, status transitions admin-only, covered by rules tests); `auditLogs` readable by admin and writable by nobody (`:270-272`); reports readable by admin or reporter only (`:248-250`); blocks restricted to blocker/admin (`:254-256`); `otpSessions` and `phoneIndex` are fully client-denied (`:260-266`); rides creation requires an approved, active driver and valid payload (`:187-188`, `driverAccess.ts:16-24`).
- **Storage rules:** deny by default; verification documents are readable/writable only by the owning user or an admin, client delete is denied (`allow delete: if false`), SVG is rejected on an image allowlist, 10 MB limit for documents and 5 MB for profile photos (`firebase/storage.rules:16-51`); profile photos are readable by signed-in users and writable/deletable only by the owner. Covered by the emulator rules tests (included in the 42 passing tests).
- **Cloud Functions concurrency:** join-request create/cancel/accept and ride status changes run in Firestore transactions; accept decrements `seatsAvailable` against the transaction's read (`joinRequests.ts:196-228`), preventing overselling and duplicate accepts; ride cancellation cascades pending request handling via its lifecycle core (`rideLifecycle.ts`).
- **Admin dashboard:** every page calls `getAdminSession()` (`apps/admin/src/lib/admin-auth.ts`; `drivers/page.tsx` is a Suspense wrapper whose `DriversOverview` performs the check); every server action calls `requireAdminSession`; the driver-documents API route requires an admin session (`api/driver-documents/[driverId]/route.ts:27`). Session cookie is `httpOnly`, `secure` in production, `sameSite=lax` (`login/actions.ts:53-59`). ID tokens are verified with revocation check (`admin-auth.ts:50`, `firebase-admin.ts`) and admin access requires the `admin: true` custom claim (`admin-auth.ts:79`). Destructive moderation actions are two-step confirmed in the UI and write an `auditLogs` entry with actor, target, reason, and before/after status.
- **Uploads:** licence/photo uploads validate file type/size client-side and in Storage rules; error mapping is covered by 8 unit tests (`firebase/tests/upload-core.test.mjs`).

## 5. Checks run for this audit

| Check | Command | Result |
|---|---|---|
| Type check | `npm run typecheck` | exit 0 |
| Lint | `npm run lint` | exit 0 |
| Build (all workspaces, admin, Expo web, functions) | `npm run build` | exit 0; admin routes `/`, `/audit-logs`, `/drivers`, `/drivers/[driverId]`, `/join-requests`, `/members`, `/members/[memberId]`, `/reports`, `/reports/[reportId]`, `/rides`, `/rides/[rideId]`, `/login` all partial-prerender (`◐`) |
| Unit tests | `node --test firebase/tests/ride-search.test.mjs firebase/tests/upload-core.test.mjs firebase/tests/twofactor.test.mjs` | 20/20 pass |
| Firestore + Storage rules emulator tests | `npm run test:rules` (with JRE on PATH) | 42/42 pass |

Not run: live Firebase deploy verification, browser/UI testing (excluded by the Phase 9 request), native device testing, load/concurrency testing against real Firestore, and `npm audit` dependency scanning.

## 6. Missing test coverage

Existing tests: `firebase/tests/firestore.rules.test.mts` (31 tests), `firebase/tests/storage.rules.test.mts` (11 tests), `firebase/tests/ride-search.test.mjs` (6), `firebase/tests/upload-core.test.mjs` (8), `firebase/tests/twofactor.test.mjs` (6). There are no tests for `otpCore.ts`, `joinRequestsCore.ts`, `rideLifecycleCore.ts`, `trustCore.ts`, the transaction bodies in `joinRequests.ts` / `rideLifecycle.ts` / `trust.ts`, or `apps/admin/src/lib/moderation.ts`. No Cloud Functions emulator test harness exists in the repository.

| Requested area | Covered today | Gap |
|---|---|---|
| Unauthorized access | Rules tests cover non-owner/non-admin reads and writes for users, drivers, rides, join requests, reports, blocks, audit logs, `otpSessions`, verification documents (31 Firestore + 11 Storage tests) | No tests that unauthenticated callers are rejected by each callable (`sendOtp`, `verifyOtp`, `createJoinRequest`, `cancelJoinRequest`, `respondToJoinRequest`, `updateRideStatus`, all `trust.ts` callables, `getMemberProfile`); no test that a non-admin is refused by the `/api/driver-documents/[driverId]` route or by `requireAdminSession` / `getAdminSession` |
| Concurrent join requests | None | No transaction test that two riders accepting the last seat result in one success and one rejection; no duplicate-request test (same rider, same ride); no test that re-accepting an already accepted/rejected request is refused |
| Seat availability | None | No test that `seatsAvailable` equals `seatsTotal` minus accepted seats after accept, cancel and ride cancellation; no test that requesting more seats than available is refused |
| Suspended accounts | One rules test: suspended driver cannot publish a ride (`firestore.rules.test.mts`, "approved drivers can publish rides; pending, rejected and suspended drivers cannot") plus the `isActive === false` checks in `joinRequests.ts:101` and `driverAccess.ts:23` | No test that a suspended user cannot create a join request (function-level), cannot have existing requests accepted, cannot start/complete/cancel rides as host, and (if that rule is adopted) cannot complete OTP sign-in |
| Ride cancellation | Rules test: host cannot change status or seats directly | No test that `updateRideStatus` cancel moves pending join requests to cancelled while leaving accepted ones as history, that riders cannot change status, or that cancellation after completion is refused |
| Admin permissions | Rules tests: admin-only writes to users, driver applications, bookings, audit logs | No tests for `apps/admin/src/lib/moderation.ts`: audit-log entry written with actor, target, reason and before/after; suspension side effects; report status transitions; no test that a non-admin with a valid session is refused (session requires the `admin: true` claim, verified by code reading only) |
| Verification-document privacy | Storage rules tests: owner and admin only, client delete denied | No test for signed-URL issuance/expiry on the admin download route; no test that another member cannot obtain a document path |
| OTP limits | `twofactor.test.mjs` covers the provider wrapper and error redaction | No tests for `evaluateSendLimit` (30 s cooldown, 5 per hour), `evaluateVerifyGate` (5 attempts, expiry, single use) or `recordFailedAttempt`; no concurrent-attempt test (M-1) |

Recommended tests are pure-function tests for the `*Core.ts` modules (they take plain inputs) plus transaction tests against the Firestore emulator for accept/cancel/status/trust and suspension.

## 7. Performance and scalability (target: 2,000–5,000 simultaneous users)

No load or concurrency test was run (the request forbids production load tests). This is an analysis of the query patterns, indexes and transaction shapes in the code.

**Read cost of ride discovery.** Every search is one `getDocs` on `rides` with a `departureAt` range for the day, `orderBy(departureAt)`, `limit(200)` (`apps/app/src/features/rides/rideRepository.ts:30,96-102`), followed by in-memory filtering in `rideCore.ts` (`filterRidesForSearch`). There is no pagination and no server-side filter on origin, destination or status. Each search therefore bills up to 200 document reads even when nothing matches. At launch volume, 2,000 users each searching a few times a day is on the order of millions of reads per day, and every cancelled/completed ride for that day is also read. Because any signed-in user can read `rides` and there is no App Check (H-1, M-3, M-4), an unauthenticated-in-cost script can amplify this.

**Missing index usage.** `firestore.indexes.json` defines `rides: status + origin.city + departureAt`, but the discovery query uses only `departureAt`, so that index is not used and the status/city fields are filtered client-side. There is no geohash or bounding-box field, so proximity matching cannot move into the query.

**Silent truncation.** On days with more than 200 departures, rides beyond the cap never reach the matcher (M-3). Growth increases both this gap and the read bill.

**Transaction contention.** `createJoinRequest`, `cancelJoinRequest`, `respondToJoinRequest` (`firebase/functions/src/joinRequests.ts:85,164,196`), `updateRideStatus` (`rideLifecycle.ts:36`) and the rating/report/block callables in `trust.ts` all use `db.runTransaction`. Accept and status changes touch the same `rides/{rideId}` document, so requests for one ride serialize. A ride has a small bounded number of seats and pending requests, so contention per document is low at this scale; the risk is retries on a hot ride if one host accepts many requests at once. Trust callables write per-pair documents plus summary documents — check that a shared `ratingSummaries/{targetId}` document is not a hot spot for popular members; if it is, contention shows as aborted transactions under burst.

**Function instances and provider latency.** `setGlobalOptions({ region, maxInstances: 10 })` (`firebase/functions/src/index.ts:7`); `sendOtp` and `verifyOtp` also set `maxInstances: 10`, `timeoutSeconds: 20` (`otp.ts:69,174`). `verifyOtp` calls 2Factor synchronously inside the request, so each in-flight instance is held for the provider round trip. A login burst across 2,000–5,000 users (for example an event ending) can exceed 10 concurrent instances and be throttled by the platform; raise `maxInstances` and consider a higher `concurrency` for these two functions after a staging test, and keep the provider timeout short so failed calls free instances quickly.

**Admin queries.** The admin data modules bound their reads: list pages fetch `PAGE_SIZE + 1` with `startAfter` cursors (`audit-logs-admin.ts:30,49`, `join-requests-admin.ts:118-121`, `reports-admin.ts:136-139`, `rides-admin.ts:147-150`, `members-admin.ts:210-213`), search boxes limit to 10–20, detail pages limit related lists to 10–50 (`rides-admin.ts:188-190`, `members-admin.ts:262-269`), and overview counts use `count()` aggregations (`overview-admin.ts:41`, `admin-common.ts:88`). This is adequate for an operations team; cost is negligible compared with app discovery.

**Growth of operational collections.** `otpSessions` and `phoneIndex` grow per phone attempt and have no TTL (L-1); at 5,000 users they remain small but grow without bound. `auditLogs` grows with every moderation action and is only queried by index; fine for launch.

**Cost risks, in order.** (1) Ride discovery reads (×200 per search, unbounded number of signed-in callers). (2) OTP SMS cost per send (H-1). (3) Callable invocation counts from unthrottled trust/join callables (M-4). Recommended Firestore budget alerts and a usage dashboard before launch.

## 8. Production configuration blockers

These are settings or decisions outside application code that must be settled before launch. None of them can be verified from the repository; the repository state is stated so the deployment step is clear.

| ID | Blocker | Repository state | Required action |
|---|---|---|---|
| B-1 | SMS OTP abuse and cost (H-1) | No App Check SDK or `enforceAppCheck`; `sendOtp` limited per phone only | Create an App Check provider per platform, enforce it on every callable, add per-caller throttling, set 2Factor budget alerts |
| B-2 | Suspension rule (H-2) | `isActive` checked at publish and create-request only | Decide the product rule for suspended hosts with existing rides/requests, then enforce at sign-in and at accept/start |
| B-3 | Production search, routing and map tiles (M-8) | Only `nominatim-dev` / `osrm-dev` providers and OSM raster tiles exist; `.env.example` states production builds default geocoding to `none` with no production provider implemented | Configure a production geocoding/autocomplete provider behind `GeocodingProvider`, a production route-distance source via `EXPO_PUBLIC_ROUTING_OSRM_URL`, and a production tile host; otherwise launch ships with search disabled or on rate-limited public services |
| B-4 | Deployment credentials and secrets | `apps/admin/.env` and `firebase/functions/.env` are gitignored; functions need `TWOFACTOR_API_KEY` (a Firebase secret, set with `functions:secrets:set` per `firebase/functions/.env.example`), `FUNCTIONS_REGION` (optional, default `asia-south1`), the admin server needs `FIREBASE_PROJECT_ID` and a service-account credential for the Admin SDK (see `firebase/functions/.env.example` and `apps/admin/.env.example`); rules and composite indexes in `firebase/firestore.indexes.json` must be deployed | Provision the production project's secrets, service-account credentials and App Check keys; deploy rules, indexes, storage rules and functions; an earlier finding in this project was that admin sign-in fails with a server configuration error when the Admin SDK credential is absent — confirm it is present in production |
| B-5 | Automated checks (H-3) | No CI workflow; rules tests require a local JRE and the Firebase emulators | Add CI running typecheck, lint, build, unit tests and `npm run test:rules` as required checks |

Not blockers but expected before a public launch: error monitoring (L-2), TTL cleanup (L-1), a retention policy for verification documents (L-4), admin security headers (M-6) and admin login backoff (M-5).

## 9. Prioritized implementation sequence (for approval after this audit)

This audit changes nothing. If approved, the order that removes launch risk fastest is:

1. Enable App Check and enforce it on all callables; add per-caller throttling on `sendOtp`; set 2Factor budget alerts (H-1, M-4, B-1).
2. Decide and enforce the suspension rule: refresh `isActive` in `respondToJoinRequest` and `updateRideStatus`, and block sign-in or disable the Auth user in `setMemberSuspended` (H-2, L-3, B-2).
3. Add CI with typecheck, lint, build, unit tests and emulator rules tests (H-3, B-5).
4. Reserve OTP verify attempts inside the transaction (M-1), then add `*Core.ts` unit tests and emulator transaction tests for concurrency, seats, cancellation, suspension, moderation and OTP limits (M-7, section 6).
5. Tighten ride schema validation (M-2); decide ride-read scope and move discovery filtering toward indexed/geo queries with pagination or an explicit cap policy (M-3, section 7).
6. Admin: login attempt backoff and security headers (M-5, M-6).
7. Production providers for geocoding/autocomplete, routing and tiles (M-8, B-3); provision deployment secrets and deploy rules/indexes/functions (B-4).
8. Operational hardening: error monitoring with PII redaction, TTL policies for `otpSessions`/`phoneIndex`, verification-document retention (L-1, L-2, L-4).

## 10. Final production-readiness assessment

**Verdict: not production-ready.** The security foundations that exist in code are sound — deny-by-default rules with emulator tests, transactional seat accounting, server-side secrets, admin pages and actions gated on a verified `admin: true` claim with audit logs. No critical vulnerability was found in the repository code.

Launch is blocked by four things, in this order: open SMS OTP sending with no App Check or per-caller limit (H-1), a suspension rule that only stops publishing and new requests (H-2), no automated check pipeline protecting the rules and build (H-3), and the absence of a production search/routing/tile provider and deployment configuration (B-3, B-4). All Medium findings should be fixed or explicitly accepted before public traffic; Low findings can follow launch.

What this assessment is based on: static inspection of the repository and the automated checks listed in section 5 (typecheck, lint, build, 20 unit tests, 42 rules tests — all passing at audit time). It is not based on runtime testing, deployment verification, penetration testing or load testing, and runtime behaviour is therefore not claimed as verified.

**Recommended next step:** approve implementation of items 1–3 of the sequence (App Check and OTP throttling, suspension enforcement, CI) as the first remediation phase; they are the smallest changes that remove the High findings and do not require product UI redesign.
