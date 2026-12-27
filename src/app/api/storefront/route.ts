import { type NextRequest, NextResponse } from "next/server";
import { getCatalogues, getOffers, getProducts } from "@/lib/storefront/data";
import { readFilters, readPage } from "@/lib/storefront/query";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const collection = searchParams.get("collection");
  if (collection !== "products" && collection !== "catalogues" && collection !== "offers") {
    return NextResponse.json({ message: "Unknown collection." }, { status: 400, headers });
  }

  const params = Object.fromEntries(searchParams);
  const filters = readFilters(params, collection === "products");
  const page = readPage(params.page);
  try {
    const result = collection === "products"
      ? await getProducts(filters, page)
      : collection === "catalogues"
        ? await getCatalogues(filters, page)
        : await getOffers(filters, page);
    return NextResponse.json(result, { headers });
  } catch {
    return NextResponse.json({ message: "The results could not be loaded." }, { status: 503, headers });
  }
}
