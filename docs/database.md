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
| `users`                 | Riders and drivers             | `phone`, `name`, `email`, `gender`, `photoURL`, `role`, `isActive`                                                                                                      |
| `drivers`               | Driver applications and status | `licenseNumber`, `licenceStoragePath`, `vehicle { make, model, registrationNumber, passengerSeats }`, `status`, `submittedAt`, `reviewedAt`, `reviewedBy`, `reviewNote` |
| `rides`                 | Offered trips                  | `driverId`, `driverName`, `vehicleSummary`, `origin`, `destination`, `departureAt`, `seatsTotal`, `seatsAvailable`, `expensePerSeat`, `notes`, `status`                 |
| `bookings`              | Seat reservations              | `rideId`, `riderId`, `seats`, `amount`, `status`, `paymentRef`                                                                                                          |
| `otpSessions`           | Short-lived OTP request state  | `phone`, `providerSessionId`, `status` (`pending`/`verified`/`locked`), `attempts`, `maxAttempts`, `expiresAt`, `issuedAt`, `sendCount`, `windowStartedAt`, `lastSentAt` |
| `phoneIndex`            | Verified phone → uid map       | `uid`, `phone`                                                                                                                                                          |
| `auditLogs`             | Admin actions                  | `actorId`, `action`, `target`, `metadata`                                                                                                                               |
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
- `rides`: readable by signed-in users. An approved host (`drivers/<uid>.status == "approved"`)
  creates a ride for their own uid with a future `departureAt`, 1–6 seats, matching
  `seatsAvailable == seatsTotal`, `expensePerSeat >= 0`, `status: "published"`, `origin.city`
  and `destination.city`, and bounded `driverName` (≤ 80), `vehicleSummary` (≤ 160) and
  `notes` (≤ 300). Updates and deletes are admin or Admin SDK only, so clients cannot change
  `seatsAvailable` or the ride status.
- `bookings`: readable by the booking's rider, the ride's driver and admins; every write goes
  through the booking transaction in Cloud Functions (Admin SDK), so clients never decrement
  `seatsAvailable`.
- `otpSessions`: no client access at all.
- `auditLogs`: readable by admins; no client can write them, even with the admin claim.
- Admin access uses the custom claim `admin: true`, checked in rules and by
  `requireAdmin()` in `apps/admin/src/lib/admin-auth.ts`.

Storage rules (`firebase/storage.rules`) keep `verificationDocuments/{userId}/...` private to
the owner and admins (images or PDF up to 10 MB) and limit `profilePhotos/{userId}/...` to
images up to 5 MB written by the owner and read by signed-in users.

Composite indexes (`firebase/firestore.indexes.json`): ride discovery by
`status + origin.city + departureAt`, a driver's rides by `driverId + departureAt`, a rider's
bookings by `riderId + createdAt`, and a ride's bookings by `rideId + status`.
