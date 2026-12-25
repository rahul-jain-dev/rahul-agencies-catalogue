import { Tags } from "lucide-react";
import { DeferredAdminSection } from "@/components/admin/deferred-admin-section";
import { requireAdmin } from "@/lib/auth/admin";

export default async function OffersAdminPage() {
  await requireAdmin();
  return <DeferredAdminSection title="Offers" icon={Tags}
    description="Offer editing and scheduling will be available in the offers phase." />;
}
