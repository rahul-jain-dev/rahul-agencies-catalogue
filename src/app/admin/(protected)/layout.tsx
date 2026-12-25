import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { BrandMark } from "@/components/admin/brand-mark";
import { requireAdmin } from "@/lib/auth/admin";
import { getAdminBranding } from "@/lib/auth/branding";
import { SignOutForm } from "./sign-out-form";
import "./admin.css";

export async function generateMetadata(): Promise<Metadata> {
  await requireAdmin();
  const { store_name } = await getAdminBranding();
  return { title: `Admin | ${store_name}` };
}

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();

  return (
    <AdminShell brand={<BrandMark />} signOut={<SignOutForm />}>
      {children}
    </AdminShell>
  );
}
