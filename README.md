# Chalte

Chalte is a shared-ride platform. This repository is an npm-workspaces monorepo that holds three
things in one place:

- **`apps/app`** — the Chalte app for riders and drivers, built with Expo (React Native for
  Android and iOS, plus a static web build).
- **`apps/admin`** — the operations dashboard, built with Next.js (App Router, Tailwind CSS 4).
- **`packages/*`** — shared TypeScript packages used by both apps and, later, Cloud Functions.
- **`firebase/`** — reserved for Firebase configuration and Cloud Functions. Not configured yet.

Who this README is for: engineers setting up the repository for the first time.

## Requirements

- Node.js **20.19 or newer** (`.nvmrc` pins 24)
- npm 10 or newer (bundled with Node 20+)

## Install

```bash
npm install
```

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
