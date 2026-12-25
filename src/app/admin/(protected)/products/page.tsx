import { Package } from "lucide-react";
import { DeferredAdminSection } from "@/components/admin/deferred-admin-section";
import { requireAdmin } from "@/lib/auth/admin";

export default async function ProductsAdminPage() {
  await requireAdmin();
  return <DeferredAdminSection title="Products" icon={Package}
    description="Product editing and stock updates will be available in the product management phase." />;
}
