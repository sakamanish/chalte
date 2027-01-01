# Chalte architecture

Chalte is a shared-ride platform built as one npm-workspaces monorepo:

- `apps/app` — Expo (React Native + web) app for riders and drivers.
- `apps/admin` — Next.js App Router dashboard for operations.
- `packages/*` — shared TypeScript packages consumed by both apps and, later, Cloud Functions.
- `firebase/` — Firebase configuration and Cloud Functions (not configured yet).

## Workspace map

| Workspace            | Path                  | Role                                                           |
| -------------------- | --------------------- | -------------------------------------------------------------- |
| `@chalte/app`        | `apps/app`            | Expo SDK 58 app using Expo Router; routes live in `src/app/`   |
| `@chalte/admin`      | `apps/admin`          | Next.js 16 (Turbopack, Tailwind CSS 4) admin dashboard         |
| `@chalte/config`     | `packages/config`     | Shared tsconfig preset, ESLint flat config and Prettier config |
| `@chalte/types`      | `packages/types`      | Shared domain types (no runtime dependencies)                  |
| `@chalte/validation` | `packages/validation` | Zod schemas shared by app, admin and functions                 |
| `@chalte/services`   | `packages/services`   | Platform-neutral business logic                                |
| `@chalte/firebase`   | `packages/firebase`   | Firebase client config validation and client SDK singletons    |
| `@chalte/ui`         | `packages/ui`         | React Native UI components for `apps/app` only                 |

## Dependency rules

- Shared packages are built to `dist/` with `tsc` and expose a `"."` export with `types` and
  `default` entries. `@chalte/firebase` also exposes `"./client"` for the client SDK
  initializers. Run `npm run build:packages` before typechecking or building an app.
- `@chalte/types`, `@chalte/validation` and `@chalte/services` must stay platform-neutral: no
  React, React Native, DOM or Node-only imports, so app, admin and Cloud Functions can all use
  them.
- `@chalte/ui` is React Native-first and is imported only by `apps/app`. The admin dashboard
  uses Tailwind CSS directly instead.
- `@chalte/firebase` keeps its main entry free of SDK imports (config validation only, used by
  admin and app) and puts the client SDK singletons behind `@chalte/firebase/client`, so the
  admin server never bundles the client SDK. Admin SDK code lives in server-only modules in
  `apps/admin/src/lib/`.

```mermaid
graph TD
  app["@chalte/app (Expo)"] --> ui["@chalte/ui"]
  app --> validation["@chalte/validation"]
  app --> services["@chalte/services"]
  app --> firebase["@chalte/firebase"]
  app --> types["@chalte/types"]
  admin["@chalte/admin (Next.js)"] --> firebase
  admin --> validation
  admin --> types
  services --> types
  validation --> zod["zod"]
  config["@chalte/config"] -. presets .-> app
  config -. presets .-> admin
  config -. presets .-> types
```

## Version alignment

- React and React DOM are pinned to `19.3.0` across the whole workspace with root `overrides`,
  matching the exact version Expo SDK 58 expects. This keeps a single React copy so hooks and
  Expo web do not break.
- TypeScript is `~6.0.3` across every workspace, matching the Expo template.
- Native packages in `apps/app` use the versions Expo SDK 58 lists in
  `node_modules/expo/bundledNativeModules.json`. Upgrade them with `npx expo install` (or the
  versions from that file) rather than `npm install <pkg>@latest`.

## App routing and bundling

- Expo Router uses `src/app/` as the route root (`_layout.tsx` is the stack, `index.tsx` is `/`).
- `apps/app/metro.config.js` adds the monorepo root to `watchFolders` and both the app and root
  `node_modules` to `resolver.nodeModulesPaths`, so Metro resolves hoisted packages and
  workspace packages.
- Web output is static (`expo export --platform web`), which can be hosted on any static host.
- `apps/admin` uses the Next.js App Router with server components by default. Firebase Admin
  SDK calls stay in server-only code (`apps/admin/src/lib/firebase-admin.ts`, guarded by
  `server-only` and validated by `apps/admin/src/env.server.ts`).

## Firebase backend

- `firebase/` holds `firebase.json` (Firestore, Storage, Functions, emulators), `.firebaserc`
  (empty until a real project is linked), `firestore.rules`, `storage.rules`,
  `firestore.indexes.json` and the separate Cloud Functions package in `firebase/functions/`
  (not a root workspace; install it with `npm install --prefix firebase/functions`).
- Cloud Functions use `firebase-admin` and `firebase-functions` v2. `src/index.ts` initializes
  the Admin SDK and sets the global region from `FUNCTIONS_REGION` (default `asia-south1`).
- `apps/app/src/lib/firebase.ts` builds the client config from `EXPO_PUBLIC_FIREBASE_*` and
  initializes `@chalte/firebase/client` lazily. Native builds persist Auth in AsyncStorage
  (`firebase-auth.native.ts`); web uses the browser default (`firebase-auth.ts`).
- Auth flow in `apps/app`: `src/features/auth/authService.ts` calls `sendOtp` / `verifyOtp`
  callables, exchanges the returned `customToken` with `signInWithCustomToken`, reads the
  profile from `users/{uid}` and signs out locally. `AuthProvider` subscribes to
  `onAuthStateChanged`, so sessions persist across restarts. Both callables are still missing
  from `firebase/functions`; the UI reports that explicitly instead of faking success.
- Join a ride (Phase 5): `packages/types/src/joinRequest.ts` defines `JoinRequestRecord`;
  `apps/app/src/features/bookings/` holds the pure UI rules (`joinRequestCore.ts`), the callable
  and Firestore service (`joinRequestService.ts`), and the panels for Request to Join on
  `/ride/[id]`, incoming requests on `/publish` and the member's requests on `/activity`.
  Writes go only through `createJoinRequest`, `cancelJoinRequest` and `respondToJoinRequest`
  in `firebase/functions/src/joinRequests.ts`; `joinRequests` is client-read-only in rules.
- Ride management (Phase 6): `RideStatus` lives in `packages/types/src/ride.ts`;
  `firebase/functions/src/rideLifecycle.ts` exposes the `updateRideStatus` callable (host only,
  transactional; pure rules in `rideLifecycleCore.ts`); `apps/app/src/features/rides/rideLifecycle.ts`
  mirrors the transitions and labels for the UI. `apps/app/src/features/bookings/HostRidesPanel.tsx`
  is the "Published by Me" tab and `MyRequestsPanel.tsx` (`JoinedRidesPanel`) the "Joined Rides"
  tab on `/activity` (My Rides). Hosts cannot change a ride's status or seats directly: the
  `rides` rules only allow admin writes.
- Trust & reputation (Phase 7): `packages/types/src/trust.ts` defines member ratings, rating
  summaries, ride reviews, reports, blocks and `MemberProfileView`; pure eligibility and summary
  rules live in `firebase/functions/src/trustCore.ts` and are applied by the callables in
  `firebase/functions/src/trust.ts` (`submitMemberRating`, `submitRideReview`, `reportMember`,
  `blockMember`, `unblockMember`, `getMemberProfile`). The app calls them through
  `apps/app/src/features/trust/trustService.ts`; forms and the Trust & safety section live in
  `apps/app/src/features/trust/`, and the member profile screen is `apps/app/src/app/member/[id].tsx`.
  `createJoinRequest` checks both block directions before creating a request. All five trust
  collections are client-read-only in rules (see `docs/database.md`).
- Admin dashboard & operations (Phase 8): all admin routes sit under `apps/admin/src/app/`
  behind `getAdminSession()` (`admin: true` claim). Data reads are server-only modules in
  `apps/admin/src/lib/` (`overview-admin.ts`, `members-admin.ts`, `rides-admin.ts`,
  `join-requests-admin.ts`, `reports-admin.ts`, `audit-logs-admin.ts`; shared helpers in
  `admin-common.ts`) using server components with search, filters, cursor pagination and
  loading/empty/error states. Moderation writes live in `apps/admin/src/lib/moderation.ts`
  (transactions + `auditLogs` entry) and are invoked through server actions in
  `app/members/actions.ts`, `app/rides/actions.ts`, `app/join-requests/actions.ts` and
  `app/reports/actions.ts`; the client forms are `components/ReasonActionForm.tsx` and
  `components/ReportDecisionForm.tsx`. Suspension (`users.isActive = false`) is enforced by the
  `rides` create rule (`memberIsActive`), `createJoinRequest` (rider and host profile check) and
  `driverAccess.assertApprovedDriver`. Report status gained `under_review` plus internal
  `adminNote`/`reviewedBy`/`reviewedAt` fields; ride and join-request admin cancellations add
  `cancelledByAdmin` fields.
- `apps/admin` uses the Admin SDK server-side only: `src/env.server.ts` validates
  `FIREBASE_*` variables with Zod (service account, or `FIREBASE_USE_EMULATORS=true` for local
  emulators) and `src/lib/admin-auth.ts` enforces the `admin: true` custom claim.
- Emulators: auth 9099, functions 5001, firestore 8080, storage 9199, UI 4000. Project id
  `demo-chalte` is used for local emulator runs; no Firebase project ID is stored in the repo.
