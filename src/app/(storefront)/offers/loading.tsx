import { CardSkeletons } from "@/components/storefront/feedback";

export default function LoadingOffers() {
  return (
    <section aria-busy="true" aria-label="Loading offers" className="store-loading-page">
      <p role="status">Loading offers…</p>
      <CardSkeletons documents />
    </section>
  );
}
