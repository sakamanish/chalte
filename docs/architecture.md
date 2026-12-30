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
| `@chalte/firebase`   | `packages/firebase`   | Firebase client configuration helpers                          |
| `@chalte/ui`         | `packages/ui`         | React Native UI components for `apps/app` only                 |

## Dependency rules

- Shared packages are built to `dist/` with `tsc` and expose a single `"."` export with
  `types` and `default` entries. Run `npm run build:packages` before typechecking or building
  an app.
- `@chalte/types`, `@chalte/validation` and `@chalte/services` must stay platform-neutral: no
  React, React Native, DOM or Node-only imports, so app, admin and Cloud Functions can all use
  them.
- `@chalte/ui` is React Native-first and is imported only by `apps/app`. The admin dashboard
  uses Tailwind CSS directly instead.
- `@chalte/firebase` starts as configuration types and helpers with no credentials. Client and
  Admin SDK wiring is added in the Firebase stage.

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
  SDK calls will stay in server-only code in the Firebase stage.
