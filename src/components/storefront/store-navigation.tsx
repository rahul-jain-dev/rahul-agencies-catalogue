"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/", label: "Catalog" }, { href: "/catalogues", label: "Company Catalogues" },
  { href: "/offers", label: "Offers" }, { href: "/about", label: "About Us" },
];

export function StoreNavigation() {
  const pathname = usePathname();
  return (
    <>
      <nav aria-label="Storefront" className="store-nav">
        {tabs.map(({ href, label }) => (
          <Link key={href} href={href} prefetch={false} aria-current={pathname === href ? "page" : undefined}
            onClick={event => { if (pathname === href && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) event.preventDefault(); }}>
            {label}
          </Link>
        ))}
      </nav>
      <Link href={pathname === "/" ? "#catalog-search" : "/#catalog-search"} prefetch={false} className="store-search-link">
        <Search size={17} aria-hidden="true" /> Search catalog
      </Link>
    </>
  );
}
