"use client";

import { ArrowUpRight, BookOpen, LayoutDashboard, Menu, Package, PanelLeftClose, PanelLeftOpen, Settings, Shapes, Tag, Tags, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";

const sections = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/catalogues", label: "Company Catalogues", icon: BookOpen },
  { href: "/admin/offers", label: "Offers", icon: Tags },
  { href: "/admin/categories", label: "Categories", icon: Shapes },
  { href: "/admin/brands", label: "Brands", icon: Tag },
  { href: "/admin/settings", label: "Store Settings", icon: Settings },
];

export function AdminShell({ brand, signOut, children }: {
  brand: ReactNode;
  signOut: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const SidebarIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const MenuIcon = mobileOpen ? X : Menu;

  return (
    <div className="store-theme admin-console" data-collapsed={collapsed} data-menu-open={mobileOpen}>
      <a className="admin-skip" href="#admin-main">Skip to content</a>
      <header className="admin-topbar">
        <button ref={menuButton} type="button" className="admin-icon-button admin-mobile-toggle"
          aria-controls="admin-navigation" aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close admin navigation" : "Open admin navigation"}
          onClick={() => setMobileOpen(!mobileOpen)}>
          <MenuIcon size={21} aria-hidden="true" />
        </button>
        <Link href="/admin" className="admin-wordmark" prefetch={false} onNavigate={() => setMobileOpen(false)}>
          {brand}
        </Link>
        <div className="admin-top-actions">
          <Link href="/" className="admin-store-link" prefetch={false}>
            View storefront <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
          {signOut}
        </div>
      </header>
      <aside className="admin-sidebar" id="admin-navigation" onKeyDown={event => {
        if (event.key === "Escape" && mobileOpen) {
          setMobileOpen(false);
          menuButton.current?.focus();
        }
      }}>
        <nav aria-label="Admin">
          <ul className="admin-nav">
            {sections.map(({ href, label, icon: Icon }) => {
              const current = href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
              return <li key={href}>
                <Link href={href} prefetch={false} aria-current={current ? "page" : undefined}
                  aria-label={label} title={collapsed ? label : undefined} onNavigate={() => {
                    if (mobileOpen) {
                      setMobileOpen(false);
                      main.current?.focus();
                    }
                  }}>
                  <Icon size={20} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              </li>;
            })}
          </ul>
        </nav>
        <button type="button" className="admin-icon-button admin-desktop-toggle" aria-expanded={!collapsed}
          aria-controls="admin-navigation" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed(!collapsed)}>
          <SidebarIcon size={20} aria-hidden="true" />
        </button>
      </aside>
      <main ref={main} id="admin-main" tabIndex={-1} className="admin-main">{children}</main>
    </div>
  );
}
