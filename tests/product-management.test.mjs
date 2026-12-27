import assert from "node:assert/strict";
import { test } from "node:test";
import { entryProduct, productDiscount, productFields, productStockFilter } from "../src/lib/admin/products.ts";
import { filterQuery, readFilters, readPage } from "../src/lib/storefront/query.ts";
import { isDefiniteProductRejection, productSaveError } from "../src/lib/admin/product-save-error.ts";

const brandId = "10000000-0000-4000-8000-000000000001";
const categoryId = "10000000-0000-4000-8000-000000000002";
const fields = {
  name: "  Product 500 g  ",
  brand_id: brandId,
  category_id: categoryId,
  mrp: "250.50",
  selling_price: "220.25",
  in_stock: false,
};

test("product database errors distinguish RLS, grants and schema errors without exposing details", () => {
  const rowSecurity = productSaveError({
    code: "42501", message: 'new row violates row-level security policy for table "products"',
  });
  assert.equal(rowSecurity.cause, "row_security");
  assert.match(rowSecurity.message, /configured in the database/);
  assert.equal(productSaveError({ code: "42501", message: "permission denied for function internal_name" }).cause, "database_permission");
  assert.equal(productSaveError({ code: "PGRST204" }).cause, "schema");
  assert.equal(productSaveError({ code: "raw response", message: "private row data" }).code, "UNKNOWN");
  assert.equal(isDefiniteProductRejection("PGRST204"), true);
  assert.equal(isDefiniteProductRejection("23514"), true);
  assert.equal(isDefiniteProductRejection("40001"), true);
  assert.equal(isDefiniteProductRejection("40003"), false);
  assert.equal(isDefiniteProductRejection("PGRST003"), false);
  assert.equal(isDefiniteProductRejection(""), false);
});

test("entry normalizes the name and preserves decimal prices and stock", () => {
  assert.deepEqual(productFields.parse(fields), {
    ...fields, name: "Product 500 g", mrp: 250.5, selling_price: 220.25,
  });
  for (const mrp of ["", "-1", "1e2", "1.001", "10000000000", "Infinity"]) {
    assert.equal(productFields.safeParse({ ...fields, mrp }).success, false, mrp);
  }
  assert.equal(productFields.safeParse({ ...fields, brand_id: "" }).success, false);
});

test("discount is calculated for genuine reductions using paise", () => {
  assert.deepEqual(productDiscount(250.50, 220.25), { savings: 30.25, percent: 12 });
  assert.deepEqual(productDiscount(5.12, 5.01), { savings: 0.11, percent: 2 });
  assert.deepEqual(productDiscount(100, 0), { savings: 100, percent: 100 });
  assert.equal(productDiscount(0, 0), null);
  assert.equal(productDiscount(20, 20), null);
  assert.equal(productDiscount(20, 21), null);
});

test("search, brand, category, stock and page coexist in list URLs", () => {
  const filters = readFilters({ q: "  Salt & Pepper ", brand: brandId, category: categoryId }, true);
  const query = filterQuery(filters);
  query.set("stock", productStockFilter(["out", "in"]));
  query.set("page", String(readPage("2")));
  assert.deepEqual(Object.fromEntries(query), {
    q: "Salt & Pepper", brand: brandId, category: categoryId, stock: "out", page: "2",
  });
  assert.equal(readFilters({ brand: "invalid" }, true).brand, "");
  assert.equal(productStockFilter("false"), "");
  assert.equal(readPage("0"), 1);
});

test("management rows accept Supabase versions and optional image metadata", () => {
  const row = {
    ...productFields.parse(fields),
    id: "10000000-0000-4000-8000-000000000003",
    updated_at: "2026-12-24T02:03:04.123456+00:00",
    brand_name: "Brand",
    category_name: "Category",
    image_url: null,
    image_path: null,
  };
  assert.equal(entryProduct.safeParse(row).success, true);
  assert.equal(entryProduct.safeParse({
    ...row, image_url: "https://example.test/products/demo.webp", image_path: "products/demo.webp",
  }).success, true);
  assert.equal(entryProduct.safeParse({ ...row, updated_at: "invalid" }).success, false);
});
