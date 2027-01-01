// Single source of truth for in-app route paths (Expo Router file routes under src/app).
export const ROUTES = {
  root: "/",
  welcome: "/welcome",
  register: "/register",
  phone: "/phone",
  otp: "/otp",
  home: "/home",
  profile: "/profile",
  profileEdit: "/profile-edit",
  driverApply: "/driver-apply",
  driverStatus: "/driver-status",
  publish: "/publish",
  search: "/search",
  activity: "/activity",
  map: "/map",
  devLogin: "/dev-login",
} as const;

export function rideDetailsRoute(rideId: string): `/ride/${string}` {
  return `/ride/${encodeURIComponent(rideId)}`;
}

export function memberProfileRoute(memberId: string, rideId?: string): `/member/${string}` {
  const base = `/member/${encodeURIComponent(memberId)}`;
  return (rideId ? `${base}?rideId=${encodeURIComponent(rideId)}` : base) as `/member/${string}`;
}
