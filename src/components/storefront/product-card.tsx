"use client";

import { ArrowUpRight } from "lucide-react";
import { useId, useState } from "react";
import type { Product } from "@/lib/storefront/data";
import { formatPrice } from "@/lib/storefront/format";
import { MediaImage } from "./media";
import { Modal } from "./modal";

function Stock({ available }: { available: boolean }) {
  return <span className={`store-badge ${available ? "store-in-stock" : "store-out-of-stock"}`}>
    <span className="store-stock-dot" aria-hidden="true" />{available ? "In stock" : "Out of stock"}
  </span>;
}

function Prices({ product }: { product: Product }) {
  const { mrp, selling_price: price } = product;
  const savings = Math.round((mrp - price) * 100) / 100;
  const discounted = mrp > 0 && savings > 0;
  return (
    <div className="store-prices">
      <div className="store-price-row">
        <strong><span className="sr-only">Selling price </span>{formatPrice(price)}</strong>
        <span className="store-mrp">MRP {discounted ? <del>{formatPrice(mrp)}</del> : formatPrice(mrp)}</span>
      </div>
      {discounted && <p className="store-saving">Save {formatPrice(savings)}</p>}
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const { mrp, selling_price: price } = product;
  const discounted = mrp > 0 && price < mrp;
  const percent = discounted ? Math.floor((Math.round((mrp - price) * 100) * 100) / Math.round(mrp * 100)) : 0;
  const discount = discounted ? `${percent || "<1"}% OFF` : null;

  return (
    <>
      <article className="store-product-card">
        <button type="button" aria-labelledby={titleId} onClick={() => setOpen(true)} aria-haspopup="dialog" />
        <div className={`store-product-media${product.in_stock ? "" : " store-sold-media"}`}>
          <MediaImage url={product.image_url} alt="" sizes="(max-width: 639px) 50vw, (max-width: 1023px) 33vw, (max-width: 1279px) 20vw, 225px" />
          {discount && <span className="store-badge store-discount">{discount}</span>}
        </div>
        <div className="store-product-content">
          <span className="store-eyebrow store-product-category">
            <strong>{product.brand_name}</strong> <span aria-hidden="true">·</span> {product.category_name}
          </span>
          <h3 id={titleId}>{product.name}</h3>
          <Prices product={product} />
          <div className="store-product-bottom"><Stock available={product.in_stock} /><ArrowUpRight size={17} aria-hidden="true" /></div>
        </div>
      </article>
      {open && <Modal title={product.name} onClose={() => setOpen(false)}>
        <div className="store-product-detail">
          <div className="store-detail-media"><MediaImage url={product.image_url} alt={product.name} sizes="(max-width: 639px) 100vw, 400px" /></div>
          <div className="store-detail-content">
            <p className="store-eyebrow">{product.brand_name} / {product.category_name}</p>
            <Prices product={product} />
            {discount && <span className="store-badge store-positive">{discount}</span>}
            <Stock available={product.in_stock} />
          </div>
        </div>
      </Modal>}
    </>
  );
}
