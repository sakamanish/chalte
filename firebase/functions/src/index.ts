import { initializeApp } from "firebase-admin/app";
import { setGlobalOptions } from "firebase-functions/v2";

const FUNCTIONS_REGION = process.env.FUNCTIONS_REGION ?? "asia-south1";

initializeApp();
setGlobalOptions({ region: FUNCTIONS_REGION, maxInstances: 10 });

export {
  cancelJoinRequest,
  createJoinRequest,
  respondToJoinRequest,
} from "./joinRequests.js";
export { sendOtp, verifyOtp } from "./otp.js";
export { updateRideStatus } from "./rideLifecycle.js";
export {
  blockMember,
  getMemberProfile,
  reportMember,
  submitMemberRating,
  submitRideReview,
  unblockMember,
} from "./trust.js";
