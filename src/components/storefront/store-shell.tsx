import Image from "next/image";
import Link from "next/link";
import { safeHttps } from "@/lib/storefront/format";
import type { StoreSettings } from "@/lib/storefront/data";
import { StoreNavigation } from "./store-navigation";

export function StoreLogo({ url }: { url: string | null | undefined }) {
  const src = safeHttps(url);
  return src ? <Image src={src} width={44} height={44} alt="" unoptimized className="store-logo store-logo-image" /> :
    <span className="store-logo" aria-hidden="true">LOGO</span>;
}

export function StoreHeader({ settings }: { settings: StoreSettings | null }) {
  return (
    <header className="store-header">
      <a className="store-skip" href="#store-main">Skip to content</a>
      <div className="store-container store-header-inner">
        <Link href="/" prefetch={false} className="store-brand">
          <StoreLogo url={settings?.logo_url} />
          <span>{settings?.store_name || "Store"}</span>
        </Link>
        <StoreNavigation />
      </div>
    </header>
  );
}

export function StoreFooter({ settings }: { settings: StoreSettings | null }) {
  return (
    <footer className="store-footer">
      <div className="store-container store-footer-inner">
        <Link href="/" prefetch={false} className="store-brand">
          <StoreLogo url={settings?.logo_url} />
          <span>{settings?.store_name || "Store"}</span>
        </Link>
        {settings?.store_name && <small>© {new Date().getFullYear()} {settings.store_name}</small>}
      </div>
    </footer>
  );
}
