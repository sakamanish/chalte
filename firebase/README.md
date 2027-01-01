# Firebase directory

This folder holds the Firebase project configuration for Chalte:

- `firebase.json` — Firestore, Storage, Functions and emulator settings
- `.firebaserc` — project aliases (empty; link your own project before deploying)
- `firestore.rules` — deny-by-default Firestore security rules
- `firestore.indexes.json` — initial composite indexes for ride and booking queries
- `storage.rules` — private verification documents and profile photos
- `functions/` — Cloud Functions package (its own `package.json` and `tsconfig.json`)

## Before you deploy

No Firebase project is linked. Add yours once (this writes the default project into
`.firebaserc`; `.firebaserc` holds only a project id, never credentials):

```bash
cd firebase
npx firebase-tools use --add
```

The emulator scripts use the local-only project id `demo-chalte` and do not need a real
project or credentials.

## Emulators

From the repository root (`firebase-tools` is a root devDependency; Java 25 or newer is
required for the Firestore emulator):

```bash
npm run emulators
```

| Emulator    | Port |
| ----------- | ---- |
| Auth        | 9099 |
| Functions   | 5001 |
| Firestore   | 8080 |
| Storage     | 9199 |
| Emulator UI | 4000 |

## Cloud Functions

`firebase/functions` is a separate npm package (not part of the root npm workspaces):

```bash
npm install --prefix firebase/functions
npm run typecheck:functions
npm run build:functions
```

`src/index.ts` initializes the Admin SDK and sets the global region from `FUNCTIONS_REGION`
(default `asia-south1`). Deploy from the repository root with
`npx firebase-tools --config firebase/firebase.json deploy --only functions --project <project-id>`.

Callable functions:

- `sendOtp({ phone })` — validates an Indian `+91` mobile number, applies a 30-second resend
  cooldown and a limit of 5 sends per number per hour, then calls 2Factor's Auto-generated SMS
  OTP endpoint `GET /API/V1/{key}/SMS/{phone}/AUTOGEN/OTP1`, using the approved DLT SMS OTP
  template `OTP1` (sender ID `SLVECH`). 2Factor generates the code and returns
  a session id; that session id is stored only in the server-only document
  `otpSessions/{sha256(phone)}` together with the phone, expiry (5 minutes), attempt counter and
  the send-limit state. The client receives only `{ sent, expiresInSeconds }`, never the session
  id. The function never calls 2Factor's voice route.
- `verifyOtp({ phone, code })` — reads only `phone` and `code` from the client, looks up the
  stored session id for that phone, and asks 2Factor `GET /API/V1/{key}/SMS/VERIFY/{sessionId}/{code}`.
  Only an explicit `Status: "Success"` with `Details: "OTP Matched"` counts as a match. Expired
  codes, a 5-attempt limit and reuse are enforced on the backend; a mismatch increments the
  stored attempt counter. On a match, a transaction re-checks the session, marks it `verified`
  (single-use) and maps the phone to a stable uid through `phoneIndex/{sha256(phone)}`; the
  function then attaches the verified phone number to the Firebase Auth user and returns
  `{ customToken, isNewUser, phone }`. The client signs in with the custom token.

The 2Factor API key is a Secret Manager secret bound to both `sendOtp` and `verifyOtp`; set it
before deploying:

```bash
npx firebase-tools functions:secrets:set TWOFACTOR_API_KEY --project <project-id>
```

For the Functions emulator, put `TWOFACTOR_API_KEY=...` in `firebase/functions/.secret.local`
(never committed). `TWOFACTOR_BASE_URL` in `.env` overrides the provider host for local testing;
leave it unset in production so requests go to `https://2factor.in`.

`sendOtp` uses only 2Factor's `/SMS/` routes (`SMS/{phone}/AUTOGEN/OTP1` and
`SMS/VERIFY/...`), never `/VOICE/`. The SMS OTP is delivered through the approved DLT template
`OTP1` (sender ID `SLVECH`), named in `TWOFACTOR_SMS_TEMPLATE` in
`functions/src/twofactor.ts`; `TWOFACTOR_OTP_TEMPLATE` is not used. SMS OTP credits must be
available on the account (`GET /API/V1/{key}/BAL/SMS`).

Join-request callables (no secrets; pure rules in `src/joinRequestsCore.ts`):

- `createJoinRequest({ rideId, seatsRequested })` — the signed-in member requests seats on another
  member's published, not-yet-departed ride with enough `seatsAvailable` (1–6 seats per request).
  The request document id is `<rideId>__<riderId>` and the check runs inside a transaction, so a
  member holds at most one active request per ride; the contribution is snapshotted as
  `seatsRequested × expensePerSeat`.
- `cancelJoinRequest({ rideId })` — the requesting member cancels their own `pending` request.
- `respondToJoinRequest({ rideId, riderId, action: "accept" | "reject" })` — host only. Accept
  re-checks the ride is still open and has enough seats, marks the request `accepted` and reduces
  the ride's `seatsAvailable` in the same transaction; reject marks it `rejected`.

Ride lifecycle callable (no secrets; pure rules in `src/rideLifecycleCore.ts`):

- `updateRideStatus({ rideId, action: "start" | "complete" | "cancel" })` — the ride host only.
  `start`: published → in_progress; `complete`: in_progress → completed; `cancel`: published or
  in_progress → cancelled, which also marks every pending join request on that ride cancelled in
  the same transaction (accepted requests stay accepted). Invalid or repeated transitions fail
  with `failed-precondition`. Requires the `joinRequests` `rideId + status` index.

Trust & reputation callables (no secrets; pure rules in `src/trustCore.ts`):

- `submitMemberRating({ rideId, targetId, rating, review? })` — rates another participant of a
  `completed` ride (1–5 stars, optional review ≤ 300). No self-rating; one rating per
  (ride, rater, target); updates `ratingSummaries/<targetId>` in the same transaction.
- `submitRideReview({ rideId, rating, comment? })` — reviews a `completed` ride (1–5 stars,
  optional comment ≤ 500); one review per member per ride, participants only.
- `reportMember({ reportedId, category, description?, rideId? })` — files a private report
  (`open`); an optional `rideId` must be a ride both members took part in; a second open report
  from the same reporter about the same member fails with `already-exists`.
- `blockMember({ targetId })` / `unblockMember({ targetId })` — add or remove the caller's own
  block. A block in either direction makes `createJoinRequest` fail with `failed-precondition`.
- `getMemberProfile({ memberId })` — public profile view: name, photo, verified badge, rating
  summary, five most recent written reviews, and whether the caller has blocked the member.

The trust collections (`memberRatings`, `ratingSummaries`, `rideReviews`, `reports`, `blocks`)
are client-read-only in `firestore.rules`; indexes for recent ratings, ride reviews, blocks and
reports are in `firestore.indexes.json`.

The join-request callables require an authenticated caller. `joinRequests` is client-read-only in
`firestore.rules` (rider, host and admins only). Composite indexes for the host list
(`driverId`, `createdAt`) and member list (`riderId`, `createdAt`) are in
`firestore.indexes.json`; deploy them with the functions.

`verifyOtp` returns a Firebase custom token with `auth.createCustomToken`, which makes the
function sign a JWT through IAM. The functions runtime service account
(`<project-number>-compute@developer.gserviceaccount.com`) needs the Service Account Token
Creator role on itself:

```bash
gcloud iam service-accounts add-iam-policy-binding \
  <project-number>-compute@developer.gserviceaccount.com \
  --member="serviceAccount:<project-number>-compute@developer.gserviceaccount.com" \
  --role="roles/iam.serviceAccountTokenCreator" --project <project-id>
```

## Rules, data model and secrets

The collections and the access each role has are listed in `docs/database.md`. In short:
clients can read their own profile and update only `name`/`updatedAt`; rides, bookings, driver
records and audit logs are written by the Admin SDK (Cloud Functions or the admin server),
which bypasses rules. Admin access uses the `admin: true` custom claim.

Account suspension and admin moderation: the admin dashboard (`apps/admin`) writes
`users.isActive = false` to suspend a member. Suspended members are refused ride creation by
the `rides` create rule (`memberIsActive`), refused join requests in `createJoinRequest`
(`permission-denied`), and `assertApprovedDriver` also rejects them. Admin ride cancellation
and join-request cancellation run transactions that keep the ride lifecycle and request
status rules; report decisions use `open → under_review → resolved | dismissed` with an
internal note. Every admin action appends an `auditLogs` document.

Deploy rules, indexes and functions after changing them:

```bash
firebase deploy --only functions,firestore:rules,firestore:indexes
```

Rules are tested against the emulators with `@firebase/rules-unit-testing`
(installed as a root dev dependency). The tests live in `firebase/tests/` and run
from the repository root with `npm run test:rules`, which uses
`firebase --config firebase/firebase.json emulators:exec --only firestore,storage --project demo-chalte`.
`firebase-tools` requires a Java 25 or newer runtime on `PATH` (or `JAVA_HOME`) for the emulators.

Never commit credentials, service-account JSON files or real `.env` files. Admin credentials
belong in `apps/admin/.env` (server-only `FIREBASE_*` variables) or your hosting secret store.
