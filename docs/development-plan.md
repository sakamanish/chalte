# Development plan

## Stage 1 — Repository inspection and foundation (current)

- [x] Architecture audit and approved monorepo layout
- [x] Root workspace configuration, TypeScript, ESLint, Prettier, `.gitignore`, `.env.example`
- [x] Shared packages: `config`, `types`, `validation`, `services`, `firebase`, `ui`
- [x] Expo app with Expo Router (`apps/app`) and static web export
- [x] Next.js admin app (`apps/admin`) with Tailwind CSS and env validation
- [x] Firebase directory skeleton and documentation

## Stage 2 — Firebase

- Create the Firebase project, enable Phone auth and 2Factor provider
- Add `firebase.json`, `.firebaserc`, Firestore and Storage rules, indexes
- Cloud Functions: OTP send/verify, instant booking transaction, admin actions
- Wire `@chalte/firebase` client and Admin SDK; add App Check

## Stage 3 — Product features

- Rider and driver flows in `apps/app` (ride search, booking, trip history)
- Admin dashboard screens in `apps/admin` (rides, bookings, drivers)
- E2E and unit tests, CI workflow (typecheck, lint, build, `expo export --platform web`)
