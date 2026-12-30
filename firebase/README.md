# Firebase directory

This folder will hold the Firebase project configuration for Chalte:

- `firebase.json` and `.firebaserc` (project wiring)
- `firestore.rules`, `firestore.indexes.json`
- `storage.rules`
- `functions/` (Cloud Functions: OTP via 2Factor, instant booking transactions)

Nothing is configured yet. Firestore, Storage, Functions and security rules are added in a
dedicated later stage, and no credentials or service-account keys belong in this folder or in
the repository.
