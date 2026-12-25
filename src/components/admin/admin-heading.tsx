import type { LucideIcon } from "lucide-react";

export function AdminHeading({ title, description, icon: Icon }: {
  title: string;
  description?: string;
  icon: LucideIcon;
}) {
  return (
    <header className="admin-page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <span className="admin-heading-icon" aria-hidden="true"><Icon size={25} /></span>
    </header>
  );
}
