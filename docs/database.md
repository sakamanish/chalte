# Chalte data model (planned)

> Status: planned. No Firestore, Storage or rules are configured in this stage. This document
> records the intended shape so packages, validation schemas and functions can be designed
> against it in the next stage.

## Conventions

- All timestamps are Firestore `Timestamp` values written by Cloud Functions or server code,
  never trusted from clients.
- Every document has `createdAt` and `updatedAt`.
- Phone numbers are stored in E.164 format (`+91XXXXXXXXXX`); OTP handling is a Cloud Function
  job backed by 2Factor. The 2Factor API key lives only in Functions secrets, never in the app.
- Instant booking (seat reservation and decrement) runs inside a Cloud Functions transaction.

## Collections (draft)

| Collection    | Purpose                         | Key fields                                                                                                  |
| ------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `users`       | Riders and drivers              | `phone`, `name`, `role`, `isActive`                                                                         |
| `drivers`     | Driver profile and verification | `userId`, `vehicle`, `status`                                                                               |
| `rides`       | Offered trips                   | `driverId`, `origin`, `destination`, `departureAt`, `seatsTotal`, `seatsAvailable`, `farePerSeat`, `status` |
| `bookings`    | Seat reservations               | `rideId`, `riderId`, `seats`, `amount`, `status`, `paymentRef`                                              |
| `otpSessions` | Short-lived OTP request state   | `phoneHash`, `expiresAt`, `attempts`                                                                        |
| `auditLogs`   | Admin actions                   | `actorId`, `action`, `target`, `metadata`                                                                   |

## Access rules (intent)

- Deny by default.
- Users read and write only their own profile fields.
- Bookings and seat counts are written through Cloud Functions; clients never decrement
  `seatsAvailable` directly.
- Admin access is granted through a custom claim (`admin: true`) and enforced in rules and in
  server code.

The concrete rules, indexes and schema validation will be written and deployed in the Firebase
stage.
