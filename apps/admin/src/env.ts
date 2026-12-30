import { z } from "zod";

const optionalPublicUrl = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.url().default("http://localhost:3000"),
);

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: optionalPublicUrl,
});

export const publicEnv = publicEnvSchema.parse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
});
