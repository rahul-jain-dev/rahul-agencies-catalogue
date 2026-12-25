import { TaxonomyManager } from "@/components/admin/taxonomy-manager";
import { requireAdmin } from "@/lib/auth/admin";
import type { SearchParams } from "@/lib/storefront/query";

export default async function CategoriesAdminPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { client } = await requireAdmin();
  return <TaxonomyManager client={client} kind="categories" params={await searchParams} />;
}
