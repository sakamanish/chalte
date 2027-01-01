# Chalte

Chalte is a shared-ride platform. This repository is an npm-workspaces monorepo that holds three
things in one place:

- **`apps/app`** — the Chalte app for riders and drivers, built with Expo (React Native for
  Android and iOS, plus a static web build).
- **`apps/admin`** — the operations dashboard, built with Next.js (App Router, Tailwind CSS 4).
- **`packages/*`** — shared TypeScript packages used by both apps and, later, Cloud Functions.
- **`firebase/`** — Firebase project configuration (rules, indexes, emulators) and the Cloud
  Functions package. No Firebase project is linked yet.

Who this README is for: engineers setting up the repository for the first time.

## Requirements

- Node.js **24.12 or newer** (`.nvmrc` pins 24)
- npm 10 or newer (bundled with Node 24)
- Java 25 or newer, only if you run the Firestore emulator

## Install

```bash
npm install
npm install --prefix firebase/functions
```

`firebase/functions` is the Cloud Functions package. It sits outside the root npm workspaces
and has its own `package.json` and lockfile.

## First run

Build the shared packages once (apps import their compiled output):

```bash
npm run build:packages
```

Run the admin dashboard (http://localhost:3000):

```bash
npm run dev:admin
```

### Admin dashboard (`apps/admin`)

Every route requires a signed-in Firebase Auth user with the custom claim `admin: true`
(`src/lib/admin-auth.ts` on the server). Grant the claim once with the Admin SDK script:

```bash
cd apps/admin && node scripts/grant-admin.mjs <firebase-uid> <admin-email>
```

Then sign in at `/login` with that account. The dashboard has:

| Route | Purpose |
|---|---|
| `/` | Operations overview: member, driver verification, ride, join-request and report counts, plus the latest admin actions |
| `/drivers`, `/drivers/[driverId]` | Driver licence verification queue and review (unchanged workflow) |
| `/members`, `/members/[memberId]` | Member search (name prefix, phone, member ID) and detail: account, ratings, rides, join requests, reports, audit history, suspend / reactivate |
| `/rides`, `/rides/[rideId]` | Ride list with status filter and search (ride ID, host, origin/destination city) and detail with join requests, reviews and admin cancel |
| `/join-requests` | Join requests with status filter and search by ride or member; cancel a pending request |
| `/reports`, `/reports/[reportId]` | Private member reports; status workflow `open → under_review → resolved / dismissed` with an internal note |
| `/audit-logs` | Read-only log of every admin action (`auditLogs`), filterable by area |

Moderation actions run in Firestore transactions with the same rules as the app
(`apps/admin/src/lib/moderation.ts`): cancelling a ride only from `published` or `in_progress`
and cancels its pending requests; only pending join requests can be cancelled; a member is
suspended by setting `users.isActive = false`, which blocks ride publishing (Firestore rules)
and new join requests (`createJoinRequest` Cloud Function). Each action writes an `auditLogs`
entry with the admin, target and reason. Deploy rules and indexes with
`firebase deploy --only firestore:rules,firestore:indexes` and functions with
`firebase deploy --only functions`; the admin app deploys as the Next.js app.

Run the Expo app. For web only, start Metro and press `w`:

```bash
npm run dev:app
```

For Android or iOS, use a **development build** instead of Expo Go (the map library,
`@maplibre/maplibre-react-native`, is not part of the Expo Go binary and cannot load there). With a
connected device or running simulator/emulator:

```bash
npm run android -w @chalte/app   # expo run:android
npm run ios -w @chalte/app       # expo run:ios (needs Xcode on macOS)
```

Both commands run Expo prebuild, add the MapLibre native module and the config plugin from
`apps/app/app.json`, and build the app; the first build is slow, later starts reuse the build. The
`android/` and `ios/` folders they generate are not committed. From a build, the JS bundle is
served by Metro: `npm run dev:app`.

## Scripts

| Command                           | What it does                                                                                 |
| --------------------------------- | -------------------------------------------------------------------------------------------- |
| `npm run build:packages`          | Compiles `packages/*` to `dist/` with TypeScript                                             |
| `npm run build`                   | Packages, then the admin production build, then the Expo static web export (`apps/app/dist`) |
| `npm run dev:admin`               | Starts `apps/admin` in development                                                           |
| `npm run dev:app`                 | Starts the Expo dev server for `apps/app`                                                    |
| `npm run typecheck`               | Builds packages, then typechecks every workspace                                             |
| `npm run lint`                    | Lints every workspace                                                                        |
| `npm run format` / `format:check` | Prettier write / check                                                                       |

## Repository layout

```
apps/app                 Expo SDK 58 app (Expo Router, routes in src/app/)
apps/admin               Next.js 16 admin dashboard (src/app/)
packages/config          Shared tsconfig, ESLint and Prettier presets
packages/types           Shared domain types
packages/validation      Zod schemas
packages/services        Platform-neutral business logic
packages/firebase        Firebase config types and helpers (no credentials)
packages/ui              React Native UI components (apps/app only)
firebase/                Firebase configuration and Cloud Functions (later stage)
docs/                    Architecture, planned data model, development plan
```

## Configuration

Environment files are not committed. Copy the example files and fill them in later:

- `.env.example` — shared variables
- `apps/app/.env.example` — `EXPO_PUBLIC_*` Firebase client values (embedded in the app bundle; never put secrets here)
- `apps/admin/.env.example` — `NEXT_PUBLIC_*` browser values and server-only Firebase Admin values

No Firebase credentials are configured yet. `apps/admin` validates its public environment at
startup with Zod (`apps/admin/src/env.ts`) and defaults `NEXT_PUBLIC_APP_URL` to
`http://localhost:3000`.

## App screens (`apps/app`)

Routes live under `apps/app/src/app/`:

| Route            | Purpose                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| `/`              | Session gate: loading, profile error or paused account states, then redirects to `/welcome`, `/register` or `/home` |
| `/welcome`       | Landing screen with entry points for new and returning users                                                        |
| `/phone`         | Mobile number entry with `+91` validation and loading/error states                                                  |
| `/otp`           | 6-digit code entry, resend countdown, missing-backend notice, verified success state                                |
| `/register`      | New-user basic profile: full name (required), optional email, gender and profile photo                              |
| `/home`          | Home tab: branding, greeting, ride search form, Publish Your Ride card, upcoming rides and recent searches          |
| `/search`        | Search tab: published rides on the chosen day matching the origin/destination by coordinates (30 km / 20 km), with availability, seats and contribution |
| `/publish`       | Publish tab: publish a ride (4-step flow) as an approved host, plus the host's incoming ride requests with Accept/Reject; otherwise driver application status |
| `/activity`      | My Rides tab: "Published by Me" lists the host's rides by status (Upcoming, In progress, Completed, Cancelled) with seats occupied/available, accepted members, pending requests with Accept/Reject, Start ride, Mark completed and Cancel ride (with inline confirmation); "Joined Rides" lists the member's requests grouped by ride lifecycle and request status, with Cancel for pending and a link to the ride |
| `/ride/[id]`     | Ride details: route and addresses, departure, host, vehicle, seats and contribution; seat picker with total contribution and Request to Join; request status and Cancel for pending; on completed rides, ride reviews plus rating/review forms for participants and a View host profile link |
| `/profile`       | Profile tab: profile details, Trust & safety section (own rating summary, recent reviews, blocked members with unblock), driver application status or "Become a driver", edit entry and logout |
| `/member/[id]`   | Member profile: name, verified badge, rating average and count, recent written reviews, Block/Unblock and Report member (optional `?rideId=` links the report to a shared ride) |
| `/profile-edit`  | Edit name, email, gender and photo; verified phone and role stay fixed                                              |
| `/driver-apply`  | Driver application: licence number, licence upload, vehicle and passenger seats                                     |
| `/driver-status` | Read-only driver application status, reviewer note and resubmit entry when rejected                                 |
| `/map`           | Location selection (Phase 2.2): pick origin and destination by search, see both as A/B pins on the map, change, swap or clear either |

Signed-in screens sit in a bottom tab bar (`Home`, `Search`, `Publish`, `Activity`, `Profile`)
inside the `(tabs)` route group. Visiting any tab without a session redirects to `/welcome`, and a
session without a profile redirects to `/register`. Recent searches are stored on the device per
user (AsyncStorage) and are never sent to the server. The Home form searches places as you type,
saves each search to recent searches and opens `/search`; hosts publish from the Publish tab.

Phone verification calls the `sendOtp` and `verifyOtp` Cloud Functions in `firebase/functions`
(see `firebase/README.md` for the `TWOFACTOR_API_KEY` secret). Until they are deployed and
`EXPO_PUBLIC_FIREBASE_*` is configured, the screens show an explicit "OTP service not connected
yet" notice and never report a successful login.

Profiles live in `users/{uid}` (`name`, `phone`, optional `email`, `gender`, `photoURL`). Profile
photos upload to `profilePhotos/{uid}/` (5 MB image limit in the app, 10 MB in Storage rules) and
driver licences to `verificationDocuments/{uid}/` (images or PDF, 10 MB). A driver application is
stored in `drivers/{uid}` with `status: "pending"` and cannot leave `pending` without an admin
claim. Rules coverage is in `firebase/tests/firestore.rules.test.mts`.

## Maps (Phase 2.1)

Rendering is MapLibre on every platform: `@maplibre/maplibre-react-native` 11.5.2 on Android and
iOS, and `maplibre-gl` on web. The reusable component is `apps/app/src/components/map/`:

- `MapView.native.tsx` — native implementation (MapLibre React Native `Map`, `Camera`, `Marker`).
- `MapView.tsx` — web implementation (MapLibre GL JS, loaded on demand).
- `MapAttribution.tsx` — the visible "© OpenStreetMap contributors" badge shown on both platforms.
- `types.ts` — platform-neutral props (`initialCenter`, `initialZoom`, `markers`, `fitCoordinates`, `connector`, `onRegionChange`).

Markers can be `default`, `origin` (orange "A" pin) or `destination` (navy "B" pin). Passing
`fitCoordinates` moves the camera to fit the selected points (padding, max zoom 14, 500 ms, zero
duration under reduced motion), and `connector` draws a dashed navy line between them.

Metro picks the native or web file automatically, so screens import from `@/components/map`.

The basemap style is `DEVELOPMENT_MAP_STYLE` in `apps/app/src/features/map/mapConfig.ts`: OpenStreetMap
raster tiles from `tile.openstreetmap.org`. **This is for development only.** The OSM tile usage
policy does not allow an app to rely on those servers for production traffic, so replace the style
with a self-hosted or paid provider style before CHALTE has real users. No GPS permission is
requested.

On web, MapLibre GL JS loads its worker from `apps/app/public/maplibre-gl-worker.mjs` (Metro cannot
resolve MapLibre's bundled worker URL). That file is a copy of
`node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs`; re-copy it whenever `maplibre-gl` is upgraded.

To check the map on this machine, see "First run" (development build for a device, `npm run dev:app`
then `w` for the browser). Sign in first: `/map` is behind the normal session gate.

## Location selection (Phase 2.2)

The `/map` screen picks a trip's origin (A) and destination (B):

- `packages/types/src/location.ts` — shared `PlaceLocation` type (`id`, `name`, `address`,
  `latitude`, `longitude`, `source`) and `LocationSelection` (`origin`, `destination`), exported
  from `@chalte/types` so the app, admin and Cloud Functions store ride locations the same way.
- `apps/app/src/features/location/selectionCore.ts` — pure reducer (`select`, `clear`, `swap`,
  `reset`), map markers (orange "A", navy "B") and coordinates for camera fit.
- `apps/app/src/features/location/RouteCard.tsx` — the From/To card: tap a row to search for it,
  clear either point with ×, swap A and B.
- `apps/app/src/features/location/PlaceSearchPanel.tsx` — search with idle, loading (skeleton),
  empty, error-with-retry and results states; choosing origin moves focus to destination.
- `apps/app/src/features/location/geocoding.ts` — `GeocodingProvider` interface and the
  development-only Nominatim provider.
- `apps/app/src/features/location/geocodingCore.ts` — pure query validation, search cache,
  Nominatim URL building, result parsing and rate-limit spacing (testable with plain Node).

### Geocoding: development-only OpenStreetMap Nominatim

Place search calls the public [Nominatim](https://nominatim.openstreetmap.org/) search API
directly from the app as a **development-only** provider:

- searches are limited to 1 request per second across the app (requests are queued and spaced);
- search runs on explicit submit only, never while typing (the public instance forbids
  autocomplete), with a 3–120 character query restricted to India (`countrycodes=in`);
- results are cached (25 queries) and normalised to `PlaceLocation[]`
  (`id` like `osm:node:123`, `name`, `address`, `latitude`, `longitude`, `source: "search"`);
- a 15-second request timeout and 429/503 handling map failures to clear messages;
- the suggestion panel shows "© OpenStreetMap contributors" linking to the OSM copyright page; the
  map already shows the OpenStreetMap tile attribution.

The public OSM service must not back a live app. `EXPO_PUBLIC_GEOCODING_PROVIDER` defaults to
`nominatim-dev` in dev builds and `none` in production builds; a production provider is
configured through the same `GeocodingProvider` interface.

Typing is debounced 450 ms, needs at least 3 characters, cancels the in-flight search and ignores
stale responses when the query changes, and keeps the loading, empty, error-with-retry, clear and
swap states.

Unchanged in this phase: the dev-only public OSM tile basemap (see `.env.example`), no GPS
permission or device location, reverse geocoding, road routing (the dashed A–B connector is a
straight line) and saving the selection to Firestore. `@chalte/types` must be rebuilt
(`npm run build:packages`) before the app sees type changes.

## Troubleshooting

**The app crashes or the map is blank in Expo Go**
MapLibre is a native module that Expo Go does not include. Use a development build: `npm run android -w @chalte/app`
or `npm run ios -w @chalte/app`. `npx @expo/agent-cli status` (in `apps/app`) reports whether the
project needs a development build.

**`Cannot find module '@chalte/...'` when running an app**
The shared packages compile to `dist/`. Run `npm run build:packages` first.

**Invalid hook call / two copies of React**
React and React DOM are pinned to `19.3.0` (the version Expo SDK 58 expects) with `overrides`
in the root `package.json`. After changing dependencies, run `npm install` and check that
`npm ls react` shows one version at the root.

**`npx expo install <package>` fails with a network error**
The version picker needs network access to Expo. Install the version listed in
`node_modules/expo/bundledNativeModules.json` for that package instead, for example
`npm install -w @chalte/app <package>@<version>`.

**Stale bundler cache**
Run `npx expo start -c` (from `apps/app`) or delete `apps/admin/.next`.

**`expo lint` / ESLint errors about a missing rule API**
ESLint is pinned to 9.x because `eslint-config-expo` still depends on `eslint-plugin-react`,
which does not support ESLint 10. Keep all workspaces on the same ESLint major.

## Documentation

- `docs/architecture.md` — workspace boundaries, dependency rules, version alignment
- `docs/database.md` — planned Firestore model (not implemented yet)
- `docs/development-plan.md` — stage checklist

## Licence

No licence has been chosen yet.

# chalte
