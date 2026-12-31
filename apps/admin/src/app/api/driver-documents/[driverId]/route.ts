import { connection } from "next/server";

import { requireAdminSession } from "@/lib/admin-auth";
import { isSafeLicencePath } from "@/lib/drivers";
import { getAdminFirestore, getAdminStorage } from "@/lib/firebase-admin";

const DRIVER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ driverId: string }> },
): Promise<Response> {
  await connection();

  try {
    await requireAdminSession();
  } catch {
    return textResponse("Admin sign-in is required.", 401);
  }

  const { driverId } = await context.params;
  if (!DRIVER_ID_PATTERN.test(driverId)) {
    return textResponse("Invalid driver reference.", 400);
  }

  try {
    const snapshot = await getAdminFirestore().collection("drivers").doc(driverId).get();
    const storagePath = snapshot.data()?.licenceStoragePath;
    if (
      !snapshot.exists ||
      typeof storagePath !== "string" ||
      !isSafeLicencePath(driverId, storagePath)
    ) {
      return textResponse("Document not found.", 404);
    }

    const file = getAdminStorage().bucket().file(storagePath);
    const [exists] = await file.exists();
    if (!exists) {
      return textResponse("Document not found.", 404);
    }

    const [metadata] = await file.getMetadata();
    const [buffer] = await file.download();
    const reportedType = typeof metadata.contentType === "string" ? metadata.contentType : "";
    // Only inert raster images and PDF are rendered inline. Anything else
    // (SVG, HTML, unknown types) is downloaded as an opaque attachment.
    const isPreviewable = /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(reportedType);
    const fileName = (storagePath.split("/").pop() ?? "licence").replace(/[^A-Za-z0-9._-]/g, "_");

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": isPreviewable ? reportedType : "application/octet-stream",
        "Content-Disposition": `${isPreviewable ? "inline" : "attachment"}; filename="${fileName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    console.error("driver document download failed", error);
    return textResponse("Couldn't load the document.", 502);
  }
}
