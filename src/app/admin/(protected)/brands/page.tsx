import { TaxonomyManager } from "@/components/admin/taxonomy-manager";
import { requireAdmin } from "@/lib/auth/admin";
import type { SearchParams } from "@/lib/storefront/query";

export default async function BrandsAdminPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { client } = await requireAdmin();
  return <TaxonomyManager client={client} kind="brands" params={await searchParams} />;
}
