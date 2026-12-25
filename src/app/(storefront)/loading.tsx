import { CardSkeletons } from "@/components/storefront/feedback";

export default function LoadingStorefront() {
  return (
    <section aria-busy="true" aria-label="Loading storefront" className="store-loading-page">
      <p role="status">Loading…</p>
      <CardSkeletons />
    </section>
  );
}
