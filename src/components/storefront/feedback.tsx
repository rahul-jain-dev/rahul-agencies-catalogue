import { CircleAlert, PackageOpen } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="store-feedback">
      <span className="store-feedback-icon"><PackageOpen size={27} strokeWidth={1.5} aria-hidden="true" /></span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, action }: { message: string; action: ReactNode }) {
  return (
    <div className="store-error" role="alert">
      <CircleAlert size={21} aria-hidden="true" />
      <p>{message}</p>
      {action}
    </div>
  );
}

export function CardSkeletons({ documents = false }: { documents?: boolean }) {
  return (
    <ul aria-hidden="true" className={documents ? "store-document-grid" : "store-product-grid"}>
      {Array.from({ length: documents ? 3 : 8 }, (_, index) => (
        <li key={index} className="store-skeleton"><div /><span /><span /></li>
      ))}
    </ul>
  );
}
