import { isFirebaseConfigComplete } from "@chalte/firebase";

import { publicEnv } from "@/env";

export default function HomePage() {
  const firebaseConfigured = isFirebaseConfigComplete({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  });

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-xl">
        <span className="inline-block rounded-full bg-[#1f6f5c] px-3 py-1 text-xs font-bold tracking-[0.15em] text-white">
          CHALTE
        </span>
        <h1 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">Chalte Admin</h1>
        <p className="mt-3 text-base leading-relaxed text-[#3d4f49]">
          Operations dashboard for Chalte. The foundation is ready: Next.js App Router, Tailwind
          CSS, Zod environment validation and the shared workspace packages.
        </p>
        <dl className="mt-8 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
            <dt className="font-medium text-[#5b6f68]">App URL</dt>
            <dd className="mt-1 font-mono text-[#10231e]">{publicEnv.NEXT_PUBLIC_APP_URL}</dd>
          </div>
          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
            <dt className="font-medium text-[#5b6f68]">Firebase</dt>
            <dd className="mt-1 text-[#10231e]">
              {firebaseConfigured ? "Configured" : "Not configured yet"}
            </dd>
          </div>
        </dl>
      </div>
    </main>
  );
}
