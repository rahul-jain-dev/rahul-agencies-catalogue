import { z } from "zod";

export const productPricePattern = "[0-9]{1,10}(\\.[0-9]{1,2})?";
const price = z.string().trim().regex(new RegExp(`^${productPricePattern}$`)).transform(Number);

export const productFields = z.object({
  name: z.string().trim().min(1).max(200).refine(value => !/[\p{Cc}\p{Cs}]/u.test(value)),
  brand_id: z.uuid(),
  category_id: z.uuid(),
  mrp: price,
  selling_price: price,
  in_stock: z.boolean(),
});

export const productVersion = z.object({ id: z.uuid(), updated_at: z.iso.datetime({ offset: true }) });

export const entryProduct = z.object({
  ...productVersion.shape, name: z.string(), brand_id: z.uuid(), category_id: z.uuid(),
  brand_name: z.string(), category_name: z.string(), mrp: z.number(), selling_price: z.number(),
  in_stock: z.boolean(), image_url: z.string().nullable(), image_path: z.string().nullable(),
});

export type EntryProduct = z.infer<typeof entryProduct>;

export function productDiscount(mrp: number, sellingPrice: number) {
  if (!Number.isFinite(mrp) || !Number.isFinite(sellingPrice) || mrp <= sellingPrice || sellingPrice < 0) return null;
  const savings = Math.round((mrp - sellingPrice) * 100) / 100;
  return { savings, percent: Math.round(100 * savings / mrp) };
}

export function productStockFilter(value: string | string[] | undefined) {
  const stock = Array.isArray(value) ? value[0] : value;
  return stock === "in" || stock === "out" ? stock : "";
}
