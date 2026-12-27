export const OFFER_POSTER_DIMENSION = 1600;
export const OFFER_POSTER_MAX_BYTES = 350_000;
export const OFFER_POSTER_TYPE = "image/webp";
export const offerBodyMaxBytes = OFFER_POSTER_MAX_BYTES + 64 * 1024;
export const offerPosterLimitMessage = `Choose a valid poster image as WebP up to ${OFFER_POSTER_DIMENSION}px and ${OFFER_POSTER_MAX_BYTES / 1000} KB.`;
