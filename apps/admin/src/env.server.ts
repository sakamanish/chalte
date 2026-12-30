import "server-only";
import { z } from "zod";

function emptyToUndefined(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

const adminServerEnvSchema = z
  .object({
    FIREBASE_PROJECT_ID: z.preprocess(
      emptyToUndefined,
      z.string().trim().min(1, "FIREBASE_PROJECT_ID is required"),
    ),
    FIREBASE_CLIENT_EMAIL: z.preprocess(emptyToUndefined, z.email().optional()),
    FIREBASE_PRIVATE_KEY: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .transform((value) => value.replace(/\\n/g, "\n"))
        .optional(),
    ),
    FIREBASE_STORAGE_BUCKET: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
    FIREBASE_USE_EMULATORS: z.preprocess(emptyToUndefined, z.enum(["true", "false"]).optional()),
  })
  .superRefine((env, context) => {
    if (env.FIREBASE_USE_EMULATORS === "true") {
      return;
    }
    if (!env.FIREBASE_CLIENT_EMAIL) {
      context.addIssue({
        code: "custom",
        path: ["FIREBASE_CLIENT_EMAIL"],
        message: "Required unless FIREBASE_USE_EMULATORS=true",
      });
    }
    if (!env.FIREBASE_PRIVATE_KEY) {
      context.addIssue({
        code: "custom",
        path: ["FIREBASE_PRIVATE_KEY"],
        message: "Required unless FIREBASE_USE_EMULATORS=true",
      });
    }
  });

export type AdminServerEnv =
  | {
      mode: "emulator";
      projectId: string;
      storageBucket: string | undefined;
    }
  | {
      mode: "service-account";
      projectId: string;
      storageBucket: string | undefined;
      clientEmail: string;
      privateKey: string;
    };

export function getAdminServerEnv(source: NodeJS.ProcessEnv = process.env): AdminServerEnv {
  const result = adminServerEnvSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid admin server environment: ${details}`);
  }

  const env = result.data;
  if (env.FIREBASE_USE_EMULATORS === "true") {
    return {
      mode: "emulator",
      projectId: env.FIREBASE_PROJECT_ID,
      storageBucket: env.FIREBASE_STORAGE_BUCKET,
    };
  }

  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    throw new Error("Invalid admin server environment: service account credentials are required.");
  }

  return {
    mode: "service-account",
    projectId: env.FIREBASE_PROJECT_ID,
    storageBucket: env.FIREBASE_STORAGE_BUCKET,
    clientEmail: env.FIREBASE_CLIENT_EMAIL,
    privateKey: env.FIREBASE_PRIVATE_KEY,
  };
}
