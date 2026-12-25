import { BookOpen, CircleCheck, CircleMinus, LayoutDashboard, Package, Shapes, Tag, Tags, type LucideIcon } from "lucide-react";
import { AdminHeading } from "@/components/admin/admin-heading";
import { getOverviewCounts } from "@/lib/admin/overview";
import { requireAdmin } from "@/lib/auth/admin";

export const dynamic = "force-dynamic";

const formatCount = new Intl.NumberFormat("en-IN");

function Metric({ label, value, icon: Icon }: { label: string; value: number | null; icon: LucideIcon }) {
  return (
    <div className="admin-metric">
      <dt><span className="admin-metric-icon" aria-hidden="true"><Icon size={18} /></span>{label}</dt>
      <dd data-unavailable={value === null}>{value === null ? "Unavailable" : formatCount.format(value)}</dd>
    </div>
  );
}

export default async function AdminPage() {
  const { client } = await requireAdmin();
  const counts = await getOverviewCounts(client);

  return (
    <>
      <AdminHeading title="Overview" description="Product availability and storefront content." icon={LayoutDashboard} />
      {Object.values(counts).includes(null) && <p className="admin-message" role="status">Some counts could not be loaded. Reload this page to try again.</p>}
      <section className="admin-section" aria-labelledby="inventory-heading">
        <h2 id="inventory-heading">Inventory</h2>
        <dl className="admin-metrics">
          <Metric label="Total products" value={counts.products} icon={Package} />
          <Metric label="In stock" value={counts.inStock} icon={CircleCheck} />
          <Metric label="Out of stock" value={counts.outOfStock} icon={CircleMinus} />
        </dl>
      </section>
      <section className="admin-section" aria-labelledby="content-heading">
        <h2 id="content-heading">Storefront content</h2>
        <dl className="admin-metrics admin-metrics-wide">
          <Metric label="Company catalogues" value={counts.catalogues} icon={BookOpen} />
          <Metric label="Active offers" value={counts.activeOffers} icon={Tags} />
          <Metric label="Categories" value={counts.categories} icon={Shapes} />
          <Metric label="Brands" value={counts.brands} icon={Tag} />
        </dl>
      </section>
    </>
  );
}
