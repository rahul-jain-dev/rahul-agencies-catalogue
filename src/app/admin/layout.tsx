import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#fafafa] text-zinc-950 [font-family:'DM_Sans',system-ui,sans-serif]">
      {children}
    </div>
  );
}
