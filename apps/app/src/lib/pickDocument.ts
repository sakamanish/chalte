import * as DocumentPicker from "expo-document-picker";

import {
  extensionForMime,
  isLicenceMimeType,
  isSupportedImageMimeType,
  LICENCE_FORMAT_MESSAGE,
  mimeTypeFromFileName,
  normalizeMimeType,
  PHOTO_FORMAT_MESSAGE,
} from "./uploadCore";

export { extensionForMime } from "./uploadCore";
export const mimeTypeFromName = mimeTypeFromFileName;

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

    const mimeType = normalizeMimeType(asset.mimeType, asset.name ?? "");
    const allowed = options.imagesOnly
      ? !!mimeType && isSupportedImageMimeType(mimeType)
      : !!mimeType && isLicenceMimeType(mimeType);
    if (!allowed || !mimeType) {
      return {
        ok: false,
        canceled: false,
        message: options.imagesOnly
          ? `${PHOTO_FORMAT_MESSAGE} Nothing was uploaded.`
          : `${LICENCE_FORMAT_MESSAGE} Nothing was uploaded.`,
      };
    }

    const size = typeof asset.size === "number" ? asset.size : null;
    if (size !== null && size <= 0) {
      return { ok: false, canceled: false, message: "That file is empty. Choose another file." };
    }
    if (size !== null && size > options.maxBytes) {
      return { ok: false, canceled: false, message: options.tooLargeMessage };
    }

    return {
      ok: true,
      file: {
        uri: asset.uri,
        name: asset.name || `upload.${extensionForMime(mimeType)}`,
        mimeType,
        size,
        webFile: typeof Blob !== "undefined" && asset.file instanceof Blob ? asset.file : undefined,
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
