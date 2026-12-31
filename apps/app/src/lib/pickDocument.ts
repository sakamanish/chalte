import * as DocumentPicker from "expo-document-picker";

export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string | null;
  size: number | null;
  webFile?: Blob;
}

export type PickDocumentResult =
  | { ok: true; file: PickedFile }
  | { ok: false; canceled: true }
  | { ok: false; canceled: false; message: string };

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  pdf: "application/pdf",
};

export function mimeTypeFromName(name: string): string | null {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXTENSION[extension] ?? null;
}

export function extensionForMime(mimeType: string): string {
  switch (mimeType) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/heic":
      return "heic";
    case "image/heif":
      return "heif";
    case "application/pdf":
      return "pdf";
    default:
      return "bin";
  }
}

export async function pickDocument(options: {
  imagesOnly?: boolean;
  maxBytes: number;
  tooLargeMessage: string;
}): Promise<PickDocumentResult> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: options.imagesOnly ? ["image/*"] : ["image/*", "application/pdf"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled) {
      return { ok: false, canceled: true };
    }
    const asset = result.assets[0];
    if (!asset) {
      return { ok: false, canceled: true };
    }

    const mimeType = asset.mimeType ?? mimeTypeFromName(asset.name);
    const isImage = !!mimeType && mimeType.startsWith("image/");
    const isPdf = mimeType === "application/pdf";
    if (!isImage && !(isPdf && !options.imagesOnly)) {
      return {
        ok: false,
        canceled: false,
        message: options.imagesOnly
          ? "Choose an image file (JPG, PNG, WebP or HEIC)."
          : "Choose an image file (JPG, PNG, WebP or HEIC) or a PDF.",
      };
    }

    const size = typeof asset.size === "number" ? asset.size : null;
    if (size !== null && size > options.maxBytes) {
      return { ok: false, canceled: false, message: options.tooLargeMessage };
    }

    return {
      ok: true,
      file: {
        uri: asset.uri,
        name: asset.name || `upload.${extensionForMime(mimeType ?? "image/jpeg")}`,
        mimeType,
        size,
        webFile: asset.file instanceof Blob ? asset.file : undefined,
      },
    };
  } catch (error) {
    return {
      ok: false,
      canceled: false,
      message: error instanceof Error ? error.message : "Couldn't open the file picker.",
    };
  }
}

export async function readFileBlob(file: PickedFile): Promise<Blob> {
  if (file.webFile) {
    return file.webFile;
  }
  const response = await fetch(file.uri);
  if (!response.ok) {
    throw new Error("Couldn't read the selected file.");
  }
  return response.blob();
}
