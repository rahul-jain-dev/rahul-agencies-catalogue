"use client";

import { ErrorState } from "@/components/storefront/feedback";

export default function StorefrontError({ retry }: { retry: () => void }) {
  return <ErrorState message="This page could not be loaded."
    action={<button type="button" className="store-button" onClick={retry}>Try again</button>} />;
}
