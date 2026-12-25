import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StoreFooter, StoreHeader } from "@/components/storefront/store-shell";
import { getStoreSettings } from "@/lib/storefront/data";
import "./storefront.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getStoreSettings().catch(() => null);
  const title = settings?.website_title || settings?.store_name || "Storefront";
  return { title: { default: title, template: `%s | ${title}` }, description: settings?.website_description };
}

export default async function StorefrontLayout({ children }: { children: ReactNode }) {
  const settings = await getStoreSettings().catch(() => null);
  return (
    <div className="storefront store-theme">
      <StoreHeader settings={settings} />
      <main id="store-main" className="store-container store-main" tabIndex={-1}>{children}</main>
      <StoreFooter settings={settings} />
    </div>
  );
}
