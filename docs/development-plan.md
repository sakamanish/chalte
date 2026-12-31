# Development plan

## Stage 1 — Repository inspection and foundation

- [x] Architecture audit and approved monorepo layout
- [x] Root workspace configuration, TypeScript, ESLint, Prettier, `.gitignore`, `.env.example`
- [x] Shared packages: `config`, `types`, `validation`, `services`, `firebase`, `ui`
- [x] Expo app with Expo Router (`apps/app`) and static web export
- [x] Next.js admin app (`apps/admin`) with Tailwind CSS and env validation
- [x] Firebase directory skeleton and documentation

## Stage 2 — Firebase backend foundation (current)

- [x] Firebase SDKs installed in `apps/app`, `packages/firebase`, `apps/admin` and `firebase/functions`
- [x] `@chalte/firebase`: client config validation and lazy Auth, Firestore, Storage and Functions singletons
- [x] Server-only Admin SDK initialization, server env validation and `requireAdmin()` guard in `apps/admin`
- [x] `firebase.json`, `.firebaserc` (no project linked yet), Firestore and Storage rules, initial indexes
- [x] Cloud Functions package skeleton and emulator ports (auth 9099, functions 5001, firestore 8080, storage 9199, UI 4000)
- [x] Environment examples for the app, admin and functions
- [ ] Link a real Firebase project (`firebase use --add`) and deploy rules, indexes and functions
- [ ] Enable Phone auth, the 2Factor provider and App Check
- [ ] Cloud Functions: OTP send/verify, instant booking transaction, admin actions

## Stage 3 — Product features

- Rider and driver flows in `apps/app` (ride search, booking, trip history)
- Admin dashboard screens in `apps/admin` (rides, bookings, drivers)
- E2E and unit tests, CI workflow (typecheck, lint, build, `expo export --platform web`)
