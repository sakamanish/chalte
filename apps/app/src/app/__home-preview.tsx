import { Redirect } from "expo-router";

import { HomeScreen } from "@/features/home/HomeScreen";
import { ROUTES } from "@/lib/routes";

// Development-only preview of the Home screen without the session gate, so the
// inline location search can be checked in a browser. Production builds
// redirect away.
export default function HomePreviewScreen() {
  if (!__DEV__) {
    return <Redirect href={ROUTES.root} />;
  }
  return <HomeScreen uid="preview-member" displayName="Preview Member" verified />;
}
