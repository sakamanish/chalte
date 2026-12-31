# CHALTE Development Audit

Read-only audit of the repository as of 2026-12-31. No application, Firebase, OTP or deployment files were changed to produce this report; the only file written is this report. Every statement below is based on reading the source files cited. Runtime behaviour (app build, device rendering, live Firebase calls) was not executed during this audit and is marked where relevant.

## 1. Executive summary

CHALTE today is an **authentication + profile + driver-application app** with a designed shell around a product that does not exist yet. The OTP sign-in flow is the most complete feature (app screens, Cloud Functions, 2Factor integration, tests for rules). Home is visually complete but its "search" and "publish" actions lead to honest "coming soon" screens, and "upcoming rides" is a static empty state. Nothing in the app reads or writes `rides`, `bookings`, `reviews`, chat or notifications, and no Cloud Function creates a ride or a booking, while the security rules allow only admins to write those collections. The admin app is a single status page; its server-side admin helpers are not wired to any route.

| # | Area | Classification |
|---|------|----------------|
| 1 | Expo Router navigation / session gating | Complete and functional (code complete; not run in this audit) |
| 2 | Phone + OTP authentication (app + Cloud Functions) | Partially implemented (code complete end-to-end; SMS delivery depends on 2Factor account/template, not verifiable here) |
| 3 | Registration and passenger profile (view, edit, photo upload) | Complete and functional |
| 4 | Driver application + licence upload + status screen | Partially implemented (submission and status work; nothing can approve the application) |
| 5 | Home screen | UI only (layout complete; data sections are placeholders/static) |
| 6 | Ride search, filters, results | Not implemented (UI shell: input card + route summary on a "coming soon" screen) |
| 7 | Publish ride | Not implemented (approval-gated "coming soon" screen) |
| 8 | Ride details | Not implemented (no route, no screen, no data access) |
| 9 | Booking | Not implemented (no route, no callable, no client write path; rules block client writes) |
| 10 | Firestore schema, rules, indexes | Partially implemented (users/drivers/verificationDocuments rules enforced and tested; rides/bookings have rules and indexes but no writer; reviews/chat/notifications/reports absent) |
| 11 | Admin application | UI only / scaffolding (one static status page; `requireAdmin` guard and Admin SDK init exist but are unused) |
| 12 | Driver verification review | Not implemented (no reviewer UI, no function, no admin write path from a client) |
| 13 | Shared components and design tokens | Complete and functional for the app; admin does not use the brand palette |
| 14 | Tests | Partially implemented (31 emulator rules tests; no unit tests for app logic or functions; no CI) |
| 15 | Documentation | Partially implemented (architecture/database/plan docs drift from current code) |

## 2. Repository structure (actual)

```
apps/app        Expo SDK 58 + Expo Router (Android, iOS, web), React Native 0.88, React 19.3
  src/app       Routes: _layout.tsx, index.tsx, (auth)/welcome|phone|otp|register,
                (tabs)/_layout|home|search|publish|activity|profile,
                driver-apply.tsx, driver-status.tsx, profile-edit.tsx
  src/components 11 shared UI components
  src/features  auth/, profile/, driver/, home/, search/
  src/lib       firebase.ts (client singletons), pickDocument.ts
  src/theme.ts  Design tokens
apps/admin      Next.js 16 App Router, Tailwind 4
  src/app       layout.tsx, page.tsx (only page), globals.css
  src/lib       firebase-admin.ts, admin-auth.ts (requireAdmin)
packages/
  config, types, validation, services, firebase, ui
firebase/
  firebase.json, .firebaserc (default project: chalte), firestore.rules, storage.rules,
  firestore.indexes.json, functions/src/{index,otp,otpCore,twofactor}.ts,
  tests/{firestore.rules.test.mts, storage.rules.test.mts}
docs/           architecture.md, database.md, development-plan.md
```

No `.github/` directory exists (no CI). `packages/services` exports only `isDefined` and `assertNever`; `packages/types` exports only type helpers. There is no domain logic package in practice.

## 3. Feature-by-feature audit

### 3.1 App screens and Expo Router navigation

Routes that exist (`apps/app/src/app/`):

- `_layout.tsx` — root `Stack` with `AuthProvider`, `SafeAreaProvider`, status bar.
- `index.tsx` — session gate: loading state, profile-error state (retry / sign out), paused-account state (`profile.isActive === false`), then redirects to `/welcome`, `/register` or `/home`.
- `(auth)/welcome.tsx`, `(auth)/phone.tsx`, `(auth)/otp.tsx`, `(auth)/register.tsx` — sign-up / sign-in funnel.
- `(tabs)/_layout.tsx` — five tabs: Home, Search, Publish, Activity, Profile, with a redirect gate when unauthenticated.
- `(tabs)/home.tsx` — redirects unauthenticated users to `/welcome`, users without a profile to `/register`, otherwise renders `HomeScreen`.
- `(tabs)/search.tsx` — reads `from/to/date/seats` params and shows a "coming soon" card.
- `(tabs)/publish.tsx` — reads the driver application and shows approval state or "coming soon".
- `(tabs)/activity.tsx` — placeholder screen ("Bookings, ride requests and trip updates will live here.").
- `(tabs)/profile.tsx` — passenger profile, photo, Edit profile, driver application entry points, sign out.
- `driver-apply.tsx`, `driver-status.tsx`, `profile-edit.tsx` — pushed outside the tab bar.

Classification: **Complete and functional** for navigation, deep-link params and auth gating. Missing routes for the core product: no `ride/[rideId]`, no booking screen, no search results, no chat, no notifications, no reviews, no admin login.

### 3.2 Authentication (phone + OTP)

- App side: `features/auth/authService.ts` calls `sendOtp` (`:166`) and `verifyOtp` (`:184`) callables, signs in with the returned custom token, and reads/writes `users/{uid}` (`fetchUserProfile :223`, `registerUserProfile :232`, `updateUserProfile :287`). `AuthProvider.tsx` subscribes to `onAuthStateChanged` and loads the profile document. `(auth)/phone.tsx` validates Indian numbers; `(auth)/otp.tsx` validates the 6-digit code and handles resend; `(auth)/register.tsx` collects name, email, gender.
- Server side: `firebase/functions/src/index.ts` exports only `sendOtp` and `verifyOtp`. `otp.ts` handles 2Factor session creation/verification, cooldown, attempts, and writes `otpSessions`/`phoneIndex` (server-only collections). `twofactor.ts` calls 2Factor `SMS/{phone}/AUTOGEN` and `SMS/VERIFY/{sessionId}/{code}` with timeouts and typed errors. `otpCore.ts` holds pure helpers (6-digit pattern, 5-minute TTL, 30-second cooldown, hourly send window, failed-attempt policy).
- Classification: **Partially implemented**. The code path is complete; the only verified gap in this audit is external (a real SMS delivery depends on the 2Factor account and its DLT-approved template) and the unit logic in `otpCore.ts`/`twofactor.ts` has no automated tests.

### 3.3 Passenger profile

- `(tabs)/profile.tsx` shows name, phone, email, gender, photo, driver-application status, and actions "Edit profile", "Become a driver" / "Update and resubmit" / "View application status", sign out.
- `profile-edit.tsx` edits name, email, gender with validation from `@chalte/validation`; `profileService.ts` uploads a profile photo to Storage and updates the user document.
- Rules: `firestore.rules:66-93` — a user can read/write only their own `users/{uid}`; fields are restricted; role changes are blocked for non-admins; `storage.rules:38-44` lets any signed-in user read profile photos and only the owner write or delete them.
- Classification: **Complete and functional** (code complete; covered indirectly by rules tests for the `users` rules).

### 3.4 Driver application and verification status

- `driver-apply.tsx` collects licence number, vehicle make/model/registration/available passenger seats and a licence document; validated with `driverApplicationSchema` (`packages/validation/src/driver.ts`).
- `driverService.ts` uploads the licence to `verificationDocuments/{uid}/licence-<ts>.<ext>` (`:96`), then writes `drivers/{uid}` with `status` (submitted as pending; resubmit path exists).
- `driver-status.tsx` shows the status copy for `pending / approved / rejected / suspended` and the review note.
- Rules: `drivers` (`firestore.rules:96-115`) — owner can create only as `pending` with the validated application shape, and can update only to resubmit a `rejected` application back to `pending`, so self-approval is blocked; only an admin can set `approved`/`rejected`/`suspended`. `verificationDocuments` (`:118-139`) — an owner may create a pending record for a file in their own folder; admin-only update/delete. The app never creates `verificationDocuments` metadata records; it stores only the Storage file and the `licenceStoragePath` on `drivers/{uid}`.
- Classification: **Partially implemented**. Owner side is complete; the **reviewer side does not exist anywhere** — no admin screen, no callable or server action approving/rejecting, so every application stays `pending` unless edited by hand in the Firebase console. This blocks publish (3.5).

### 3.5 Home screen

- `features/home/HomeScreen.tsx` renders: greeting header with avatar/photo, `SearchCard` (`:120`), `PublishRideCard`, "My upcoming rides" section with `UpcomingRidesCard`, "Recent searches" section with `RecentSearchesCard`. Recent searches are real: persisted per user in `AsyncStorage` (`features/search/recentSearches.ts`, up to 5) and saved on search submit (`HomeScreen.tsx:74-86`).
- `UpcomingRidesCard.tsx` is a static empty state: "No upcoming rides yet" — it never queries `bookings` or `rides`.
- `SearchCard.tsx` is a real form (from, to, travel date, seats) that validates and pushes to `/search` with params; `PublishRideCard.tsx` pushes to `/publish`.
- Classification: **UI only**. Layout, accessibility labels and states are complete; only recent searches have real data. Upcoming rides is hard-coded, and both primary CTAs land on placeholders.

### 3.6 Ride search, filters and results

- `(tabs)/search.tsx` parses the params, shows a summary card ("from → to", date, seats) and a `NoticeBanner` titled "Ride search is coming soon" (`:62`). No Firestore query, no result list, no filters (time, price, gender, vehicle), no sorting, no empty/loading/error list states.
- Supporting utilities exist only for date chips: `features/search/searchDates.ts` (`buildTravelDateOptions`, `describeTravelDate`, ISO helpers). Nothing queries a `rides` collection.
- The rules would allow reading `rides` for any signed-in user (`firestore.rules:142`), and one composite index exists for `status + origin.city + departureAt` and one for `driverId + departureAt` (`firebase/firestore.indexes.json`). They are unused by any code.
- Classification: **Not implemented** (with a UI shell and a saved-search input).

### 3.7 Publish ride

- `(tabs)/publish.tsx` loads the driver application on focus (`:60` `isApproved`). Not a driver → "Become a driver"; pending/rejected/suspended → status messaging and action; approved → card titled "Ride publishing is coming soon" (`:135`).
- No publish form, no ride creation callable, no validation schema for rides, no write path. `rides` is admin-write-only in rules (`firestore.rules:143`), so a client cannot create a ride even if a form were added.
- Classification: **Not implemented** (gated placeholder).

### 3.8 Ride details

No route, component, service or schema exists. `rides` documents have no defined TypeScript type (`packages/types` holds only helpers) and no validation schema. Classification: **Not implemented**.

### 3.9 Booking

No route, screen, service, callable or schema. `bookings` can be read only by the rider, the ride's driver or an admin, and written only by an admin (`firestore.rules:148-160`), which is the intended "booking transaction runs in a Cloud Function" design — but that function does not exist (`firebase/functions/src/index.ts` exports only `sendOtp`, `verifyOtp`). `packages/services` has no seat/expense/status rules. Two composite indexes for bookings exist and are unused. Classification: **Not implemented**.

### 3.10 Firestore collections, schemas and security rules

Collections referenced in `firebase/firestore.rules`:

| Collection | Rules | Client usage | Notes |
|---|---|---|---|
| `users/{uid}` | own read/write, admin read, field-validated | authService, profileService | Used |
| `drivers/{uid}` | owner create/update (validated), admin read/update | driverService | Used for submit only; no reviewer |
| `verificationDocuments/{docId}` | owner create own path, admin update/delete | driverService (Storage path) + rules | Document metadata not written by app; Storage rules cover file access |
| `rides/{rideId}` | read: signed-in; write: admin only | none | No schema, no writer |
| `bookings/{bookingId}` | read: participant/admin; write: admin only | none | No schema, no writer |
| `otpSessions/{sessionId}` | deny all clients | functions only | Server-only, correct |
| `phoneIndex/{phoneKey}` | deny all clients | functions only | Server-only, correct |
| `auditLogs/{logId}` | read admin, write false (server-only) | none | No code writes audit logs yet |

Not present at all (no rules, no schema, no code): `reviews`, chat (`chatThreads`/messages), `notifications`, `reports`. `firebase/storage.rules` covers `verificationDocuments/{userId}/{fileName}` (read by owner or admin, create/update by owner, delete disabled) and `profilePhotos/{userId}/{fileName}` (read by any signed-in user, create/update/delete by owner).

Classification: **Partially implemented**. The foundation (default-deny rules, field validation, server-only collections, 4 composite indexes) is solid and tested; the product collections are defined in rules only.

### 3.11 Admin application

- `apps/admin/src/app/page.tsx` is a single landing page showing the app URL and whether Firebase env is configured. No login page, no dashboard, no tables, no server actions or route handlers.
- `src/lib/firebase-admin.ts` (Admin SDK init with server-only env) and `src/lib/admin-auth.ts` (`requireAdmin`, checking an `admin` custom claim) exist but **no file imports them** — grep finds no usage outside `src/lib`.
- `globals.css` uses a green palette (`--background: #f5f7f6`, `--foreground: #10231e`, teal accents in the page) that is not the CHALTE brand palette.
- Classification: **UI only / scaffolding** for the app; **Not implemented** for driver verification, user management, rides, bookings and reports.

### 3.12 Driver verification review

Depends on an admin identity (custom claim `admin`, used by `isAdmin()` in rules) and an admin UI or callable to set `drivers.status`, `reviewedBy`, `reviewNote`, `reviewedAt` and the `verificationDocuments` status. Neither exists. Classification: **Not implemented**.

### 3.13 Shared components, design tokens and responsive layout

- App components: `AuthScaffold`, `BrandMark`, `Button`, `GenderSelector`, `NoticeBanner`, `OtpInput`, `ProfilePhotoField`, `StatusChip`, `TabIcon`, `TabScreen`, `TextField`. They use tokens from `src/theme.ts` and include accessibility labels/roles and pressed/disabled states.
- `src/theme.ts` implements the brand palette: background `#FFF9F3`, ink/accent `#172B4D`, primary `#FF6B35`, plus pressed (`#E2571F`), soft (`#FFEDE4`) and a darker `primaryText` `#C2410C` documented for text contrast on light surfaces (4.96:1). Spacing, radii, shadows and typography scales are defined.
- Responsiveness: `TabScreen.tsx` switches to a constrained wide layout at `width >= 700`; auth screens use `AuthScaffold` with its own scroll/keyboard handling. No NativeWind/Tailwind in the app (plain `StyleSheet`), which differs from the originally planned stack.
- `packages/ui` contains only `Screen`.
- Classification: **Complete and functional** for the app; the admin app has **no shared tokens** and does not match the brand palette.

### 3.14 Tests

- `firebase/tests/firestore.rules.test.mts` — 21 tests; `firebase/tests/storage.rules.test.mts` — 10 tests; run via `npm run test:rules` with the Firebase emulators.
- No unit tests anywhere for `otpCore.ts`, `twofactor.ts`, `searchDates.ts`, `recentSearches.ts`, validation schemas, `driverService`, `profileService` or the admin guard; no component or E2E tests; no CI workflow.
- Classification: **Partially implemented**.

### 3.15 Documentation drift

- `docs/architecture.md:8,79` still says Cloud Functions are "not configured yet" and the project list is empty; `firebase/.firebaserc` now pins the default project `chalte`, and the functions package contains the OTP callables.
- `docs/development-plan.md` marks "Link a real Firebase project" and "Cloud Functions: OTP send/verify" as unchecked, and still lists Phone auth + 2Factor provider as pending, while the code uses 2Factor OTP + custom token rather than Firebase Phone auth.
- `docs/database.md` describes the planned collections, which is ahead of the code but matches the rules.

## 4. Dependencies between features

```
Auth (done) ──> Profile (done) ──> Driver application (submit done)
                                        │
                                        └─> Admin review  ◀── Admin login + admin claim
                                                 │
                                                 └─> Publish ride ──> Ride details ──> Booking
Search results ◀── Publish ride (rides exist)          │
        │                                              └─> Activity / upcoming rides
        └──> Ride details ──> Booking ──> Reviews, Chat, Notifications
```

- Publish, search results, ride details, booking and activity all depend on a ride creation path and on the `rides` / `bookings` client types and validation schemas, none of which exist.
- Publish depends on driver approval; driver approval depends on admin identity and an admin write path.
- Search UI depends on rides existing; today it is a placeholder regardless.
- Booking requires a server-side transaction (seat decrement, status transition) in Cloud Functions plus pure seat/expense rules in `packages/services`, because clients cannot write `bookings` or `rides`.

## 5. Architectural problems observed

1. **No ride/booking backend at all.** Rules are admin-write-only for `rides` and `bookings`, and no callable writes them. A client-side read model exists in rules and indexes only; the next feature must include a Cloud Function (createRide / bookSeat / cancelBooking) and shared types/schemas.
2. **No admin identity bootstrap.** `requireAdmin` relies on an `admin` custom-claim token. Nothing sets that claim (no script, no function, no doc step coded), and `admin-auth.ts`/`firebase-admin.ts` are orphaned.
3. **Domain logic package is empty.** `packages/services` only has two helpers, so seat math, expense split and ride/booking status transitions have nowhere to live yet; functions cannot import them because they do not exist.
4. **No shared domain types.** `packages/types` has only type utilities; `User`, `DriverApplication` etc. are defined piecemeal in validation or feature files. Ride/Booking/Review/ChatThread types are absent.
5. **Admin visual identity mismatch.** The admin app uses its own green palette and has no shared token file; the brand palette is only in `apps/app/src/theme.ts`.
6. **OTP unit logic untested.** The core rules of `otpCore.ts` and the 2Factor client have no unit tests; only Firebase rules are tested.
7. **No CI.** Nothing enforces typecheck, lint, build or rules tests on change.
8. **Docs drift** (section 3.15) — a new contributor following `docs/architecture.md` would think functions and the Firebase project are not set up.
9. **Auth is custom OTP with 2Factor, not Firebase Phone auth**, which the plan mentions. This is an intentional earlier decision but the docs still name Phone auth/App Check as pending without reflecting the 2Factor implementation.
10. **Error handling, loading states and validation are consistently implemented** in the auth/profile/driver features (typed `AuthFailure`, inline field errors, retry) — this is the pattern new features should follow.

## 6. Recommended development order

1. **Admin bootstrap and driver review (unblocks publish).**
   - Define `packages/types` domain types (`UserProfile` move, `Ride`, `Booking`, `DriverApplication`, etc.) and Zod schemas for rides/bookings in `packages/validation`.
   - Add a documented one-time way to grant the `admin` custom claim (script or admin function).
   - Build the admin login page (Firebase Auth, `requireAdmin`) and a driver-verification review screen that updates `drivers/{uid}` and `verificationDocuments` (via server action / route handler using the existing Admin SDK init), writing `auditLogs`.
2. **Ride publishing (server + form).**
   - Pure ride rules in `packages/services` (seat defaults, status transitions, departure time validation).
   - Callable `publishRide` (or validated callable set) that creates `rides/{rideId}` as an approved driver, plus app form in `(tabs)/publish.tsx`; wire `UpcomingRidesCard` to real `bookings`/`rides` for the driver's rides.
3. **Search and ride details.**
   - Firestore query for `rides` by status, origin city, destination, date range (add the missing composite index for `status + origin.city + destination.city + departureAt` if needed), results list with filters and empty/error states in `(tabs)/search.tsx`; detail route `ride/[rideId]`.
4. **Booking transaction and activity.**
   - Callable `bookSeat` / `cancelBooking` with Firestore transaction decrementing `seatsAvailable`, creating `bookings`, status transitions; wire the booking button on the ride detail screen and `(tabs)/activity.tsx` to real bookings. Update `UpcomingRidesCard`.
5. **Admin operations screens** — users, rides, bookings, drivers, reports; reuse one admin shell with brand tokens.
6. **Post-booking features** — reviews, ride chat, notifications (new rules, indexes, functions, screens).
7. **Quality gates** — unit tests for `otpCore.ts`, `twofactor.ts`, `searchDates.ts`, validation schemas and new services rules; a CI workflow running typecheck, lint, build and `test:rules`; reconcile `docs/architecture.md`, `docs/database.md`, `docs/development-plan.md` with the actual state.

## 7. Audit classification legend used above

- **Complete and functional** — code path implemented end to end for its stated scope, with screens and persistence.
- **UI only** — screen/layout exists but data is static or no backend interaction.
- **Partially implemented** — some layers exist (e.g. submit but no review; code but no template); named gaps are listed.
- **Not implemented** — no code exists beyond a placeholder screen or an unused rule/index.
- **Broken** — would fail at runtime. No feature was found in this state from code inspection; runtime was not exercised in this audit.
