import type { LucideIcon } from "lucide-react";
import { AdminHeading } from "./admin-heading";

export function DeferredAdminSection({ title, icon: Icon, description }: {
  title: string;
  icon: LucideIcon;
  description: string;
}) {
  return (
    <>
      <AdminHeading title={title} icon={Icon} />
      <section className="admin-section admin-panel">
        <h2>Management pending</h2>
        <p>{description}</p>
      </section>
    </>
  );
}
