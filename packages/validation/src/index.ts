import { z } from "zod";

export { z };

export const requiredString = (label: string) => z.string().trim().min(1, `${label} is required`);

export const idSchema = requiredString("id");
