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
} as const;
