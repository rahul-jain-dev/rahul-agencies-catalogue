import { CardSkeletons } from "@/components/storefront/feedback";

export default function LoadingCatalogues() {
  return (
    <section aria-busy="true" aria-label="Loading company catalogues" className="store-loading-page">
      <p role="status">Loading company catalogues…</p>
      <CardSkeletons documents />
    </section>
  );
}
