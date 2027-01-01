# Chalte data model

> Status: Firebase foundation configured. Firestore and Storage rules and the initial composite
> indexes live in `firebase/`. Not done yet: linking a real Firebase project, deploying rules
> and the Cloud Functions that write bookings, OTP sessions and audit logs.

## Conventions

- All timestamps are Firestore `Timestamp` values written by Cloud Functions or server code,
  never trusted from clients.
- Every document has `createdAt` and `updatedAt`.
- Phone numbers are stored in E.164 format (`+91XXXXXXXXXX`); OTP handling is a Cloud Function
  job backed by 2Factor. The 2Factor API key lives only in Functions secrets, never in the app.
- Instant booking (seat reservation and decrement) runs inside a Cloud Functions transaction.

## Collections (draft)

| Collection              | Purpose                        | Key fields                                                                                                                                                              |
| ----------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                 | Riders and drivers             | `phone`, `name`, `email`, `gender`, `photoURL`, `role`, `isActive`; admin suspension adds `suspensionReason`, `suspendedAt`, `suspendedBy`, reactivation adds `reactivatedAt`, `reactivatedBy`, `reactivationNote` |
| `drivers`               | Driver applications and status | `licenseNumber`, `licenceStoragePath`, `vehicle { make, model, registrationNumber, passengerSeats }`, `status`, `submittedAt`, `reviewedAt`, `reviewedBy`, `reviewNote` |
| `rides`                 | Offered trips                  | `driverId`, `driverName`, `vehicleSummary`, `origin`, `destination`, `departureAt`, `seatsTotal`, `seatsAvailable`, `expensePerSeat`, `notes`, `status` (`published`, `in_progress`, `completed`, `cancelled`), plus `startedAt` / `completedAt` / `cancelledAt` set by the lifecycle function |
| `bookings`              | Seat reservations              | `rideId`, `riderId`, `seats`, `amount`, `status`, `paymentRef`                                                                                                          |
| `joinRequests`          | Requests to join a ride       | `rideId`, `driverId`, `riderId`, `riderName`, `riderVerified`, `seatsRequested`, `contributionPerSeat`, `totalContribution`, `status` (`pending`/`accepted`/`rejected`/`cancelled`), `createdAt`, `updatedAt`, `respondedAt`; doc id is `<rideId>__<riderId>` |
| `memberRatings`         | Ratings of a member after a completed ride | `rideId`, `raterId`, `raterName`, `targetId`, `rating` (1–5), optional `review` (≤ 300), `createdAt`; doc id is `<rideId>__<raterId>__<targetId>` |
| `ratingSummaries`       | Running average per rated member | `ratingSum`, `ratingsCount`, `averageRating`, `updatedAt`; doc id is the member uid |
| `rideReviews`           | Reviews of a completed ride | `rideId`, `authorId`, `authorName`, `rating` (1–5), optional `comment` (≤ 500), `createdAt`; doc id is `<rideId>__<authorId>` |
| `reports`               | Member reports (private)       | `reporterId`, `reportedId`, optional `rideId`, `category` (`inappropriate_behaviour`, `harassment`, `safety_concern`, `misleading_profile`, `no_show`, `other`), optional `description` (≤ 500), `status` (`open`/`under_review`/`resolved`/`dismissed`), internal `adminNote`, `adminNoteBy`, `adminNoteUpdatedAt`, `reviewedBy`, `reviewedAt`, `createdAt`, `updatedAt`; doc id is `<reporterId>__<reportedId>` |
| `blocks`                | Member blocks                  | `blockerId`, `blockedId`, `createdAt`; doc id is `<blockerId>__<blockedId>` |
| `otpSessions`           | Short-lived OTP request state  | `phone`, `providerSessionId`, `status` (`pending`/`verified`/`locked`), `attempts`, `maxAttempts`, `expiresAt`, `issuedAt`, `sendCount`, `windowStartedAt`, `lastSentAt` |
| `phoneIndex`            | Verified phone → uid map       | `uid`, `phone`                                                                                                                                                          |
| `auditLogs`             | Admin actions                  | `actorId`, `actorEmail`, `action`, `targetType` (`member`/`ride`/`joinRequest`/`report`/`driver`), `targetId`, `summary`, `reason`, `createdAt`. Actions: `member.suspended`, `member.reactivated`, `ride.cancelled`, `joinRequest.cancelled`, `report.under_review`, `report.resolved`, `report.dismissed`, `report.note`, plus driver review actions |
| `verificationDocuments` | Private verification records   | `userId`, `type`, `storagePath`, `status`                                                                                                                               |

## Access rules (implemented in `firebase/firestore.rules`)

- Deny by default. Collections without a rule, including future ones, are closed.
- `users`: a user reads their own profile, creates it once with `role: "rider"` and
  `isActive: true`, and updates only `name`, `email`, `gender`, `photoURL` and `updatedAt`.
  `phone`, `role`, `isActive` and `createdAt` are fixed after creation; admins can update or
  delete profiles.
- `drivers`: the owner reads their own application and creates it with `status: "pending"`, a
  valid licence number, a licence path under `verificationDocuments/<uid>/` and vehicle details.
  The owner cannot change status while pending; a rejected applicant may resubmit, which always
  returns to `pending`. Only admins (or the Admin SDK) can set `approved`, `rejected` or
  `suspended` and add review notes.
- `verificationDocuments`: private to the owner and admins. A user submits a `pending` record
  only for a path under `verificationDocuments/<uid>/`; only admins change a status or delete.
- Ride lifecycle (Phase 6): ride `status` is separate from join-request `status`. There is no
  automatic status change on the clock; only the host moves a ride through the
  `updateRideStatus` Cloud Function (`firebase/functions/src/rideLifecycle.ts`, pure rules in
  `rideLifecycleCore.ts`): `published` → `in_progress` ("start"), `in_progress` → `completed`
  ("complete"), and `published` or `in_progress` → `cancelled` ("cancel"). `completed` and
  `cancelled` are final. Cancelling reads the ride and its `pending` join requests in one
  transaction, marks the ride `cancelled` and every pending request `cancelled`; accepted
  requests stay `accepted` as the historical record and members see the ride as cancelled.
  New join requests require the ride to be `published`, so rides that have started, completed
  or been cancelled accept none. `joinRequests` has a `rideId + status` index for that query.
- `rides`: readable by signed-in users. An approved host (`drivers/<uid>.status == "approved"`)
  creates a ride for their own uid with a future `departureAt`, 1–6 seats, matching
  `seatsAvailable == seatsTotal`, `expensePerSeat >= 0`, `status: "published"`, `origin.city`
  and `destination.city`, and bounded `driverName` (≤ 80), `vehicleSummary` (≤ 160) and
  `notes` (≤ 300). Updates and deletes are admin or Admin SDK only, so clients cannot change
  `seatsAvailable` or the ride status.
- `bookings`: readable by the booking's rider, the ride's driver and admins; every write goes
  through the booking transaction in Cloud Functions (Admin SDK), so clients never decrement
  `seatsAvailable`.
- `joinRequests`: readable by the requesting member (`riderId`), the ride host (`driverId`) and
  admins; clients cannot write them. `createJoinRequest`, `cancelJoinRequest` and
  `respondToJoinRequest` (Cloud Functions, Admin SDK, `firebase/functions/src/joinRequests.ts`)
  run the checks in a Firestore transaction using the pure rules in `joinRequestsCore.ts`:
  - create: signed-in member for themselves only; ride exists and is `published`, has not
    departed, has enough `seatsAvailable`; the member is not the host; no active (`pending` or
    `accepted`) request already exists. The contribution is `seatsRequested × expensePerSeat`,
    snapshotted from the ride. Seat limits: 1–6 per request.
  - accept (host only, pending only): ride still `published` and not departed, and
    `seatsAvailable >= seatsRequested`; marks the request `accepted` and reduces
    `seatsAvailable` by the requested seats in the same transaction, so a repeated accept or two
    accepts competing for the last seats cannot oversell.
  - reject (host only, pending only): marks the request `rejected` without touching seats.
  - cancel (requesting member only, pending only): marks the request `cancelled`. An accepted
    request cannot be cancelled by the member in this phase; the host cancels the ride instead.
  - A new request replaces the member's earlier rejected or cancelled record for the same ride.
- Trust & reputation (Phase 7): `memberRatings`, `ratingSummaries` and `rideReviews` are readable
  by any signed-in member. `reports` are readable only by admins and the reporter
  (`reporterId`), never by the reported member; `blocks` only by admins and the blocker
  (`blockerId`). All five collections are client-read-only: every write goes through the Cloud
  Functions in `firebase/functions/src/trust.ts` (pure rules in `trustCore.ts`), which run in a
  transaction with deterministic document ids, so a duplicate submit is rejected.
  - `submitMemberRating`: rater and target must have taken part in the same `completed` ride
    (the host `driverId`, or a member whose join request is `accepted`); no self-rating; one
    rating per rater, target and ride (stars 1–5, review ≤ 300). `ratingSummaries/<targetId>`
    (`ratingSum`, `ratingsCount`, `averageRating` to 2 decimals) is updated in the same
    transaction; a member with no ratings has no summary and shows "No ratings yet".
  - `submitRideReview`: completed-ride participants only, one review per member per ride
    (`rideReviews/<rideId>__<authorId>`, stars 1–5, comment ≤ 500).
  - `reportMember`: no self-report, valid category, optional description ≤ 500, optional
    `rideId` only when both members took part in that ride; a second report from the same
    reporter about the same member while one is `open` fails with `already-exists`. A new report
    replaces an earlier resolved or dismissed one at the same document id.
  - `blockMember` / `unblockMember`: no self-block; one block per (blocker, blocked).
    `createJoinRequest` also reads both block directions inside its transaction and refuses a
    new request with `failed-precondition` when either member has blocked the other. Existing
    rides and join requests are not deleted.
  - `getMemberProfile`: signed-in callable returning the public member profile (name, photo,
    verified badge from an approved `drivers` record, rating summary, five most recent written
    reviews, and whether the caller has blocked the member). Report documents are never returned.
- Admin operations (Phase 8, `apps/admin/src/lib/moderation.ts`): every write is a server-side
  transaction that re-reads the target and appends an `auditLogs` entry in the same commit.
  - Audit entries also record `previousStatus` and `nextStatus` (e.g. `published → cancelled`,
    `open → under_review`, `active → suspended`) so the audit log shows before and after.
  - Member suspension sets `users.isActive = false` (reactivation sets it back to `true`).
    Suspended members cannot create rides (the `rides` create rule checks `memberIsActive`) or
    create join requests (`createJoinRequest` refuses with `permission-denied`; requesting a
    suspended host's ride fails with `failed-precondition`). Existing rides and requests stay.
  - Ride cancellation by an admin follows the driver lifecycle: only `published` or
    `in_progress` rides can be cancelled; their pending join requests become `cancelled`;
    the ride gets `status: "cancelled"`, `previousStatus`, `cancelledByAdmin`,
    `adminCancellationReason`, `cancelledRequestCount`, `updatedAt`.
  - Admin cancellation of a join request is limited to `pending` requests (adds
    `cancelledByAdmin`, `adminCancellationReason`, `updatedAt`).
  - Report review moves `open → under_review → resolved | dismissed` (terminal statuses are
    final); resolving or dismissing needs an internal note; an admin note can also be saved
    without changing the status. Fields: `status`, `adminNote`, `adminNoteBy`,
    `adminNoteUpdatedAt`, `reviewedBy`, `reviewedAt`, `updatedAt`. Reports stay private to
    admins and the reporter; notes are never returned to the app.
  - Composite indexes added for admin lists: `rides` (`status` + `departureAt`, `driverName` +
    `departureAt`), `reports` (`status` + `createdAt`, `status` + `category` + `createdAt`,
    `category` + `createdAt`, `reportedId` + `createdAt`, `reporterId` + `createdAt`),
    `auditLogs` (`targetId` + `createdAt`), `joinRequests` (`rideId` + `createdAt`), plus the
    Phase 7 trust indexes; member name search uses the automatic single-field index.
- `otpSessions`: no client access at all.
- `auditLogs`: readable by admins; no client can write them, even with the admin claim.
- Admin access uses the custom claim `admin: true`, checked in rules and by
  `requireAdmin()` in `apps/admin/src/lib/admin-auth.ts`.

Storage rules (`firebase/storage.rules`) keep `verificationDocuments/{userId}/...` private to
the owner and admins (images or PDF up to 10 MB) and limit `profilePhotos/{userId}/...` to
images up to 5 MB written by the owner and read by signed-in users.

Composite indexes (`firebase/firestore.indexes.json`): a driver's rides by
`driverId + departureAt`, a rider's bookings by `riderId + createdAt`, and a ride's bookings
by `rideId + status`. (The original `status + origin.city + departureAt` ride-discovery index
is no longer needed by the current query and can be removed with `firebase deploy --only
firestore:indexes`.)

Ride discovery (`apps/app/src/features/rides/rideRepository.ts`) reads rides departing on the
chosen local day, ordered by `departureAt` and capped at 200 candidates. Matching then happens
on the client in `apps/app/src/features/rides/routeMatching.ts`: the requested origin must be
within 30 km of the ride's stored origin and the requested destination within 20 km of the
ride's stored destination (great-circle distance), with travel direction preserved. Both
thresholds are in `ROUTE_MATCH_THRESHOLDS`. Requests or legacy rides without coordinates fall
back to the place-name match. Rides beyond the 200-candidate cap for a day are not examined.
