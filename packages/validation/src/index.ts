import { z } from "zod";

export { z };

export const requiredString = (label: string) => z.string().trim().min(1, `${label} is required`);

export const idSchema = requiredString("id");

export {
  fullNameSchema,
  formatIndiaPhone,
  genderSchema,
  INDIA_DIAL_CODE,
  otpSchema,
  phoneNumberSchema,
  toE164India,
} from "./auth.js";
export type { Gender } from "./auth.js";

export { emailSchema, normalizeEmail, optionalEmailSchema } from "./profile.js";

export {
  driverApplicationSchema,
  licenceNumberSchema,
  MAX_PASSENGER_SEATS,
  MIN_PASSENGER_SEATS,
  normalizeLicenceNumber,
  normalizeRegistrationNumber,
  passengerSeatsSchema,
  registrationNumberSchema,
  vehicleMakeSchema,
  vehicleModelSchema,
} from "./driver.js";
export type { DriverApplicationInput } from "./driver.js";
