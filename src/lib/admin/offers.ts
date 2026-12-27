import { z } from "zod";
import { searchTerm, type SearchParams } from "@/lib/storefront/query";

export const offerLimits = { title: 200, subtitle: 2000, badge: 60 };
export const offerStatuses = ["active", "scheduled", "expired", "hidden"] as const;
export type OfferStatus = (typeof offerStatuses)[number];
export type OfferFilterStatus = "" | OfferStatus;

const controlCharacters = /[\p{Cc}\p{Cs}]/u;
const istOffsetMs = 330 * 60 * 1000;
const istInputPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

const istDateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

export function formatIstDateTime(value: string) {
  return istDateTimeFormatter.format(new Date(value));
}

export function istInputToUtc(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = istInputPattern.exec(trimmed);
  if (!match) return null;
  const [, y, m, d, h, min] = match;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const hour = Number(h);
  const minute = Number(min);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;

  const wallUtc = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(wallUtc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute
  ) {
    return null;
  }
  return new Date(wallUtc - istOffsetMs).toISOString();
}

export function utcToIstInput(value: string | null | undefined): string {
  if (!value) return "";
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "";
  const ist = new Date(time + istOffsetMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}`;
}

export function getOfferStatus(
  offer: { is_active: boolean; starts_at: string | null; ends_at: string | null },
  now = new Date(),
): OfferStatus {
  if (!offer.is_active) return "hidden";
  const nowMs = now.getTime();
  if (offer.starts_at && new Date(offer.starts_at).getTime() > nowMs) return "scheduled";
  if (offer.ends_at && new Date(offer.ends_at).getTime() < nowMs) return "expired";
  return "active";
}

export const offerVersion = z.object({ id: z.uuid(), updated_at: z.iso.datetime({ offset: true }) });

const optionalIstTimestamp = z.string().trim().max(32).transform((value, ctx) => {
  if (!value) return null;
  const iso = istInputToUtc(value);
  if (!iso) {
    ctx.addIssue({ code: "custom", message: "Enter a valid date and time in IST." });
    return z.NEVER;
  }
  return iso;
});

export const offerFields = z.object({
  title: z.string().trim().min(1, "Enter an offer title.").max(offerLimits.title)
    .refine(value => !controlCharacters.test(value), "Enter an offer title on one line."),
  subtitle: z.string().trim().max(offerLimits.subtitle)
    .refine(value => !controlCharacters.test(value.replace(/[\t\n\r]/g, "")), "Enter a plain-text description.")
    .transform(value => value || null),
  badge_text: z.string().trim().max(offerLimits.badge)
    .refine(value => !controlCharacters.test(value), "Enter a badge label on one line.")
    .transform(value => value || null),
  brand_id: z.string().trim().transform((value, ctx) => {
    if (!value) return null;
    const parsed = z.uuid().safeParse(value);
    if (!parsed.success) {
      ctx.addIssue({ code: "custom", message: "Select a valid brand." });
      return z.NEVER;
    }
    return parsed.data;
  }),
  starts_at: optionalIstTimestamp,
  ends_at: optionalIstTimestamp,
  is_active: z.boolean(),
  show_on_banner: z.boolean(),
}).refine(
  data => !data.starts_at || !data.ends_at || new Date(data.ends_at).getTime() >= new Date(data.starts_at).getTime(),
  { message: "End date and time must be on or after the start date and time.", path: ["ends_at"] },
);

export const adminOffer = offerVersion.extend({
  brand: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  title: z.string(),
  subtitle: z.string().nullable(),
  badge_text: z.string().nullable(),
  image_url: z.string().nullable(),
  starts_at: z.iso.datetime({ offset: true }).nullable(),
  ends_at: z.iso.datetime({ offset: true }).nullable(),
  is_active: z.boolean(),
  show_on_banner: z.boolean(),
});

export type AdminOffer = z.infer<typeof adminOffer>;
export type OfferFeedback = { message: string; success?: boolean; warning?: string };
export type OfferFilters = { q: string; status: OfferFilterStatus; brand: string };

function first(value: SearchParams[string]) {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function readOfferFilters(params: SearchParams): OfferFilters {
  const statusRaw = first(params.status);
  const status = (offerStatuses as readonly string[]).includes(statusRaw) ? (statusRaw as OfferStatus) : "";
  const brandRaw = first(params.brand);
  const brandParsed = z.uuid().safeParse(brandRaw);
  return {
    q: searchTerm(first(params.q)),
    status,
    brand: brandParsed.success ? brandParsed.data.toLowerCase() : "",
  };
}

export function offerFilterQuery(filters: OfferFilters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  if (filters.brand) params.set("brand", filters.brand);
  return params;
}
