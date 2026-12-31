import { z } from "zod";

export const MIN_PASSENGER_SEATS = 1;
export const MAX_PASSENGER_SEATS = 6;

export function normalizeLicenceNumber(value: string): string {
  return value.toUpperCase().replace(/[\s-]+/g, "");
}

export function normalizeRegistrationNumber(value: string): string {
  return value.toUpperCase().replace(/[\s-]+/g, "");
}

// After normalisation: state code (2 letters) + RTO (2 digits) + serial (4-13 alphanumerics).
const LICENCE_PATTERN = /^[A-Z]{2}\d{2}[A-Z0-9]{4,13}$/;

// Standard state registrations (KA01AB1234) or Bharat series (22BH1234AA).
const REGISTRATION_PATTERN = /^(?:[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4}|\d{2}BH\d{4}[A-Z]{1,2})$/;

export const licenceNumberSchema = z
  .string()
  .transform(normalizeLicenceNumber)
  .pipe(
    z.string().regex(LICENCE_PATTERN, "Enter a valid driving licence number, e.g. DL0420110149646"),
  );

export const registrationNumberSchema = z
  .string()
  .transform(normalizeRegistrationNumber)
  .pipe(
    z
      .string()
      .regex(REGISTRATION_PATTERN, "Enter a valid vehicle registration number, e.g. KA01AB1234"),
  );

export const vehicleMakeSchema = z
  .string()
  .trim()
  .min(2, "Vehicle make must be at least 2 characters")
  .max(40, "Vehicle make must be 40 characters or fewer");

export const vehicleModelSchema = z
  .string()
  .trim()
  .min(1, "Vehicle model is required")
  .max(40, "Vehicle model must be 40 characters or fewer");

export const passengerSeatsSchema = z
  .number({ message: "Enter the number of passenger seats" })
  .int("Use a whole number of seats")
  .min(MIN_PASSENGER_SEATS, `At least ${MIN_PASSENGER_SEATS} passenger seat`)
  .max(MAX_PASSENGER_SEATS, `Up to ${MAX_PASSENGER_SEATS} passenger seats`);

export const driverApplicationSchema = z.object({
  licenseNumber: licenceNumberSchema,
  vehicle: z.object({
    make: vehicleMakeSchema,
    model: vehicleModelSchema,
    registrationNumber: registrationNumberSchema,
    passengerSeats: passengerSeatsSchema,
  }),
});

export type DriverApplicationInput = z.infer<typeof driverApplicationSchema>;
