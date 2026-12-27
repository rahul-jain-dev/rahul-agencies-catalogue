import { PRODUCT_PHOTO_DIMENSION, PRODUCT_PHOTO_MAX_BYTES } from "./product-photo";

// Accept the still WebP layouts produced by browser canvas encoders.
export function isStillWebP(buffer: ArrayBuffer, maxDimension: number, maxBytes: number) {
  if (buffer.byteLength < 26 || buffer.byteLength > maxBytes) return false;
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const fourCC = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (fourCC(0) !== "RIFF" || fourCC(8) !== "WEBP" || view.getUint32(4, true) !== buffer.byteLength - 8) return false;

  const uint24 = (at: number) => bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
  let offset = 12;
  let canvas: [number, number] | undefined;
  let hasProfile = false;
  let hasAlphaChunk = false;
  while (offset + 8 <= bytes.length) {
    const kind = fourCC(offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + size;
    const next = end + (size % 2);
    if (next > bytes.length || (next !== end && bytes[end] !== 0)) return false;

    if (kind === "VP8X" && offset === 12 && size === 10) {
      // Browser encoders can embed a color profile. Reject animation, EXIF and XMP.
      if ((view.getUint32(start, false) & 0xcfffffff) !== 0) return false;
      canvas = [uint24(start + 4) + 1, uint24(start + 7) + 1];
    } else if (kind === "ICCP" && canvas && offset === 30 && (bytes[20] & 0x20)) {
      if (size < 128 || view.getUint32(start, false) !== size || fourCC(start + 36) !== "acsp") return false;
      hasProfile = true;
    } else if (kind === "ALPH" && canvas && (bytes[20] & 0x10) && !hasAlphaChunk && size > 1) {
      hasAlphaChunk = true;
    } else {
      if (next !== bytes.length) return false;
      let width: number;
      let height: number;
      if (kind === "VP8 " && size > 10) {
        const frame = uint24(start);
        if ((frame & 0x11) !== 0x10 || ((frame >> 1) & 7) > 3 || (frame >>> 5) > size - 10
          || uint24(start + 3) !== 0x2a019d) return false;
        if (canvas && Boolean(bytes[20] & 0x10) !== hasAlphaChunk) return false;
        width = view.getUint16(start + 6, true) & 0x3fff;
        height = view.getUint16(start + 8, true) & 0x3fff;
      } else if (kind === "VP8L" && size > 5 && bytes[start] === 0x2f && !hasAlphaChunk) {
        const frame = view.getUint32(start + 1, true);
        if (frame >>> 29 !== 0) return false;
        width = (frame & 0x3fff) + 1;
        height = ((frame >>> 14) & 0x3fff) + 1;
      } else {
        return false;
      }
      return width > 0 && height > 0 && Math.max(width, height) <= maxDimension
        && (!canvas || (width === canvas[0] && height === canvas[1] && hasProfile === Boolean(bytes[20] & 0x20)));
    }
    offset = next;
  }
  return false;
}

export function isProductWebP(buffer: ArrayBuffer) {
  return isStillWebP(buffer, PRODUCT_PHOTO_DIMENSION, PRODUCT_PHOTO_MAX_BYTES);
}
