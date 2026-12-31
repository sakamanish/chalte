import { z } from "zod";

export const INDIA_DIAL_CODE = "+91";

export const phoneNumberSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number");

export const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit OTP");

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(60, "Name must be 60 characters or fewer")
  .regex(/^[A-Za-z][A-Za-z .'-]*$/, "Use letters, spaces, dots, hyphens or apostrophes");

export const genderSchema = z.enum(["male", "female", "other"], {
  message: "Choose how you want to be identified",
});

export type Gender = z.infer<typeof genderSchema>;

export function toE164India(phoneNumber: string): string {
  return `${INDIA_DIAL_CODE}${phoneNumber}`;
}

export function formatIndiaPhone(phoneNumber: string): string {
  const digits = phoneNumber.replace(/\D/g, "");
  if (digits.length === 10) {
    return `${INDIA_DIAL_CODE} ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return `${INDIA_DIAL_CODE} ${digits}`;
}
