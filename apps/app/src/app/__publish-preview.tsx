import type { PlaceLocation, RideRecord } from "@chalte/types";
import { Redirect } from "expo-router";

import { AuthHeading } from "@/components/AuthScaffold";
import { TabScreen } from "@/components/TabScreen";
import { PublishFlow } from "@/features/publish/PublishFlow";
import { buildRidePayload } from "@/features/rides/rideCore";
import { ROUTES } from "@/lib/routes";

const sampleOrigin: PlaceLocation = {
  id: "preview-pune",
  name: "Pune, Maharashtra, India",
  address: "Pune, Maharashtra, India",
  latitude: 18.5204,
  longitude: 73.8567,
  source: "search",
};
const sampleDestination: PlaceLocation = {
  id: "preview-mumbai",
  name: "Mumbai, Maharashtra, India",
  address: "Mumbai, Maharashtra, India",
  latitude: 19.076,
  longitude: 72.8777,
  source: "search",
};

async function previewSubmit(input: {
  uid: string;
  driverName?: string | null;
  draft: Parameters<typeof buildRidePayload>[0]["draft"];
}): Promise<{ ok: true; data: RideRecord }> {
  await new Promise((resolve) => setTimeout(resolve, 250));
  const payload = buildRidePayload(input);
  return { ok: true, data: { id: "preview-ride", ...payload } };
}

// Development-only preview of the Publish a Ride flow without the session gate,
// so its steps and validation can be checked in a browser. Production builds
// redirect away. Submitting here never writes to Firestore.
export default function PublishPreviewScreen() {
  if (!__DEV__) {
    return <Redirect href={ROUTES.root} />;
  }
  return (
    <TabScreen testID="publish-preview-screen">
      <AuthHeading
        eyebrow="Ride hosts"
        title="Publish a ride"
        subtitle="Dev preview: sample route pre-selected, publishing is simulated."
      />
      <PublishFlow
        uid="preview-host"
        hostName="Preview Host"
        initialPlaces={{ origin: sampleOrigin, destination: sampleDestination }}
        vehicleSeed={{
          make: "Maruti Suzuki",
          model: "Ertiga",
          registrationNumber: "MH12AB1234",
          passengerSeats: 4,
        }}
        onSubmit={previewSubmit}
      />
    </TabScreen>
  );
}
