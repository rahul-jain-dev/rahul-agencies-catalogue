import { PRODUCT_PHOTO_DIMENSION, PRODUCT_PHOTO_MAX_BYTES, PRODUCT_PHOTO_TYPE } from "./product-photo";

export function compressProductPhoto(file: File, signal: AbortSignal, progress: (value: number) => void) {
  return compressWebP(file, signal, progress, {
    maxDimension: PRODUCT_PHOTO_DIMENSION, maxBytes: PRODUCT_PHOTO_MAX_BYTES, filename: "product.webp",
  });
}

export async function compressWebP(file: File, signal: AbortSignal, progress: (value: number) => void,
  { maxDimension, maxBytes, filename }: { maxDimension: number; maxBytes: number; filename: string }) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  const canvas = document.createElement("canvas");
  try {
    image.src = url;
    await image.decode();
    signal.throwIfAborted();
    const context = canvas.getContext("2d");
    if (!context || !image.naturalWidth || !image.naturalHeight) throw new Error("Image could not be decoded");

    const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
    let dimension = Math.min(longestSide, maxDimension);
    const qualities = [0.88, 0.72, 0.55, 0.4];
    const attempts = 4 * qualities.length;
    let attempt = 0;
    for (let pass = 0; pass < 4; pass++) {
      const scale = dimension / longestSide;
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of qualities) {
        signal.throwIfAborted();
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, PRODUCT_PHOTO_TYPE, quality));
        signal.throwIfAborted();
        if (blob?.type !== PRODUCT_PHOTO_TYPE || !blob.size) throw new Error("WebP encoding failed");
        if (blob.size <= maxBytes) {
          progress(100);
          return new File([blob], filename, { type: PRODUCT_PHOTO_TYPE });
        }
        progress(Math.round(100 * ++attempt / attempts));
      }
      dimension *= 0.75;
    }
    throw new Error(`Photo could not be compressed to ${maxBytes / 1000} KB`);
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
    canvas.height = 0;
  }
}
