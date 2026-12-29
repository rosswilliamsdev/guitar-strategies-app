/**
 * @fileoverview Pictures of recommendations. The files are private, so pages
 * link to our own route, which checks access and sends the picture.
 */

/** Pictures are shrunk in the browser first, so real ones are far smaller. */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** The address of a recommendation's picture, or undefined without one. */
export function getImagePath(recommendation: {
  id: string;
  imageUrl: string | null;
  updatedAt: Date;
}): string | undefined {
  if (!recommendation.imageUrl) return undefined;
  // The version makes an open page load a replaced picture
  return `/api/recommendations/${recommendation.id}/image?v=${recommendation.updatedAt.getTime()}`;
}

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);

/**
 * The picture's type from its contents. The type sent with an upload is only a
 * claim. Null means it isn't a picture we accept.
 */
export function detectImageType(
  bytes: Uint8Array,
): { type: string; extension: string } | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return { type: "image/jpeg", extension: "jpg" };
  }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { type: "image/png", extension: "png" };
  }
  // "RIFF", four bytes of size, then "WEBP"
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return { type: "image/webp", extension: "webp" };
  }
  return null;
}
