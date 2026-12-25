import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/admin/brand-mark";
import { getAdmin } from "@/lib/auth/admin";
import { getAdminBranding } from "@/lib/auth/branding";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { store_name } = await getAdminBranding();
  return { title: `Admin sign in | ${store_name}` };
}

export default async function AdminLoginPage() {
  if (await getAdmin()) redirect("/admin");

  return (
    <main className="store-theme grid min-h-dvh place-items-center px-4 py-10">
      <section aria-labelledby="login-heading" className="w-full max-w-sm rounded-(--card-radius) border border-(--line) bg-(--surface)">
        <div className="rounded-t-[calc(var(--card-radius)-1px)] border-b border-(--line) bg-(--accent-surface) px-6 py-5 font-(family-name:--heading-font) text-(--accent) sm:px-8">
          <BrandMark />
        </div>
        <div className="p-6 sm:p-8">
          <h1 id="login-heading" className="font-(family-name:--heading-font) text-2xl font-bold tracking-tight text-(--accent)">Admin sign in</h1>
          <LoginForm />
          <Link href="/" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-(--control-radius) text-sm font-semibold text-(--positive) underline underline-offset-4">
            <ArrowLeft size={16} aria-hidden="true" /> View storefront
          </Link>
        </div>
      </section>
    </main>
  );
}
