import { BookOpen } from "lucide-react";
import { DeferredAdminSection } from "@/components/admin/deferred-admin-section";
import { requireAdmin } from "@/lib/auth/admin";

export default async function CataloguesAdminPage() {
  await requireAdmin();
  return <DeferredAdminSection title="Company Catalogues" icon={BookOpen}
    description="Catalogue editing and file management will be available in the company catalogue phase." />;
}
