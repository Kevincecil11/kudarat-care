"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { site } from "@/lib/site";
import { formatINR, pointsFor, shippingFor } from "@/lib/format";
import { useCart } from "./CartProvider";
import { Photo } from "../Photo";
import { Icon } from "../Icon";
import "./cart-drawer.css";

// Slide-out bag: opens when something is added, shows every line, quantities and a running total.
export function CartDrawer() {
  const { isOpen, closeCart, detailed, subtotal, count, setQty, remove } = useCart();
  const pathname = usePathname();
  const closeRef = useRef<HTMLButtonElement>(null);
  const shipping = shippingFor(subtotal);
  const freeAbove = site.shipping.freeAbove;
  const toFree = Math.max(0, freeAbove - subtotal);

  useEffect(() => {
    closeCart();
  }, [pathname, closeCart]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    window.dispatchEvent(new CustomEvent("kc:scroll-lock", { detail: true }));
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.dispatchEvent(new CustomEvent("kc:scroll-lock", { detail: false }));
      window.removeEventListener("keydown", onKey);
      opener?.focus({ preventScroll: true });
    };
  }, [isOpen, closeCart]);

  return (
    <>
      <div className={isOpen ? "cd-scrim is-on" : "cd-scrim"} onClick={closeCart} aria-hidden="true" />
      <aside className={isOpen ? "cd is-on" : "cd"} role="dialog" aria-modal="true" aria-label="Your bag" inert={!isOpen}>
        <div className="cd__hd">
          <h2>
            Your bag <span>({count})</span>
          </h2>
          <button ref={closeRef} type="button" className="icon-btn" aria-label="Close bag" onClick={closeCart}>
            <Icon name="close" size={22} />
          </button>
        </div>

        {detailed.length ? (
          <>
            <div className="cd__meter" role="status">
              <p>
                {toFree > 0 ? (
                  <>
                    Add <b>{formatINR(toFree)}</b> more for free shipping
                  </>
                ) : (
                  <>
                    <Icon name="check" size={16} /> You have free shipping
                  </>
                )}
              </p>
              <span className="cd__bar">
                <span style={{ width: `${Math.min(100, (subtotal / freeAbove) * 100)}%` }} />
              </span>
            </div>

            <ul className="cd__body" data-lenis-prevent>
              {detailed.map(({ product, qty, lineTotal }) => (
                <li key={product.slug} className="cd__line">
                  <Link href={`/products/${product.slug}`} className="cd__img" tabIndex={-1} aria-hidden="true" onClick={closeCart}>
                    <Photo k={product.images[0]} alt="" sizes="80px" />
                  </Link>
                  <div>
                    <Link href={`/products/${product.slug}`} className="cd__name" onClick={closeCart}>
                      {product.name}
                    </Link>
                    <p className="cd__meta">
                      {product.size ? `${product.size} · ` : ""}
                      {formatINR(product.price)} each
                    </p>
                    <div className="cd__row">
                      <div className="qty qty--sm" role="group" aria-label={`Quantity for ${product.name}`}>
                        <button type="button" onClick={() => setQty(product.slug, qty - 1)} aria-label={qty === 1 ? `Remove ${product.name}` : "Decrease quantity"}>
                          <Icon name="minus" size={14} />
                        </button>
                        <output aria-live="polite">{qty}</output>
                        <button type="button" onClick={() => setQty(product.slug, qty + 1)} aria-label="Increase quantity" disabled={qty >= product.stock}>
                          <Icon name="plus" size={14} />
                        </button>
                      </div>
                      <button type="button" className="text-btn" onClick={() => remove(product.slug)}>
                        Remove
                      </button>
                    </div>
                  </div>
                  <b className="cd__total">{formatINR(lineTotal)}</b>
                </li>
              ))}
            </ul>

            <div className="cd__ft">
              <dl className="cd__sum">
                <dt>
                  Subtotal ({count} item{count === 1 ? "" : "s"})
                </dt>
                <dd>{formatINR(subtotal)}</dd>
                <dt>Shipping</dt>
                <dd>{shipping ? formatINR(shipping) : "Free"}</dd>
                <dt className="cd__grand">Total</dt>
                <dd className="cd__grand">{formatINR(subtotal + shipping)}</dd>
              </dl>
              <p className="cd__points">
                <Icon name="gift" size={16} /> Earn <b>{pointsFor(subtotal)}</b> {site.rewards.name} points with this order
              </p>
              <div className="cd__actions">
                <Link href="/checkout" className="btn btn-primary btn-block" onClick={closeCart}>
                  Checkout · {formatINR(subtotal + shipping)}
                </Link>
                <Link href="/cart" className="btn btn-ghost btn-block" onClick={closeCart}>
                  View bag
                </Link>
              </div>
            </div>
          </>
        ) : (
          <div className="cd__empty">
            <Icon name="bag" size={34} />
            <p>Your bag is empty.</p>
            <Link href="/shop" className="btn btn-primary" onClick={closeCart}>
              Shop the range
            </Link>
          </div>
        )}
      </aside>
    </>
  );
}
