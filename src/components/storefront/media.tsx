import { ImageOff } from "lucide-react";
import Image from "next/image";
import { safeHttps } from "@/lib/storefront/format";

export function MediaImage({ url, alt, className, sizes, onError }: {
  url: string | null | undefined; alt: string; className?: string; sizes?: string; onError?: () => void;
}) {
  const src = safeHttps(url);
  if (!src) return <span className="store-media-placeholder" aria-hidden="true"><ImageOff size={26} strokeWidth={1.35} /></span>;
  return <Image src={src} alt={alt} fill unoptimized sizes={sizes} className={className} onError={onError} />;
}
