import Image from "next/image";
import { getAdminBranding } from "@/lib/auth/branding";

export async function BrandMark() {
  const { store_name, logo_url } = await getAdminBranding();
  return (
    <div className="flex min-w-0 items-center gap-3">
      {logo_url ? (
        <Image src={logo_url} alt="" width={44} height={44} unoptimized className="size-11 shrink-0 rounded-md object-contain" />
      ) : (
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-md border border-dashed border-zinc-300 text-[10px] font-semibold text-zinc-600">
          LOGO
        </span>
      )}
      <span className="min-w-0 wrap-break-word font-semibold">{store_name}</span>
    </div>
  );
}
