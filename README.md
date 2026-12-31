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

Run the Expo app (Metro dev server; press `w` for web, or use the Expo Go / development build
for a device):

```bash
npm run dev:app
```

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
| `/search`        | Search tab placeholder: shows the last search details; actual ride search arrives in a later milestone              |
| `/publish`       | Publish tab: requires an approved driver application, shows the current status and links to apply or review it      |
| `/activity`      | Activity tab placeholder: bookings, ride requests and trip updates arrive in later milestones                       |
| `/profile`       | Profile tab: profile details, driver application status or "Become a driver", edit entry and logout                 |
| `/profile-edit`  | Edit name, email, gender and photo; verified phone and role stay fixed                                              |
| `/driver-apply`  | Driver application: licence number, licence upload, vehicle and passenger seats                                     |
| `/driver-status` | Read-only driver application status, reviewer note and resubmit entry when rejected                                 |

Signed-in screens sit in a bottom tab bar (`Home`, `Search`, `Publish`, `Activity`, `Profile`)
inside the `(tabs)` route group. Visiting any tab without a session redirects to `/welcome`, and a
session without a profile redirects to `/register`. Recent searches are stored on the device per
user (AsyncStorage) and are never sent to the server. Ride search and ride publishing are not
implemented yet: the Home form validates the route, saves it to recent searches and opens the
Search placeholder, and the Publish tab explains driver approval instead of publishing anything.

Phone verification calls the `sendOtp` and `verifyOtp` Cloud Functions in `firebase/functions`
(see `firebase/README.md` for the `TWOFACTOR_API_KEY` secret). Until they are deployed and
`EXPO_PUBLIC_FIREBASE_*` is configured, the screens show an explicit "OTP service not connected
yet" notice and never report a successful login.

Profiles live in `users/{uid}` (`name`, `phone`, optional `email`, `gender`, `photoURL`). Profile
photos upload to `profilePhotos/{uid}/` (5 MB image limit in the app, 10 MB in Storage rules) and
driver licences to `verificationDocuments/{uid}/` (images or PDF, 10 MB). A driver application is
stored in `drivers/{uid}` with `status: "pending"` and cannot leave `pending` without an admin
claim. Rules coverage is in `firebase/tests/firestore.rules.test.mts`.

## Troubleshooting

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
