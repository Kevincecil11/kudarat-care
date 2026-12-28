"use client";
import { useEffect, useState } from "react";
import { formatINR } from "@/lib/format";
import { useCart } from "./cart/CartProvider";
import "./sticky-buy.css";

// Phones only: once the main Add to bag block scrolls out of view, a slim bar keeps price and the button in reach.
export function StickyBuy({ slug, name, price, mrp, stock }: { slug: string; name: string; price: number; mrp?: number | null; stock: number }) {
  const { add, openCart, lines } = useCart();
  const [show, setShow] = useState(false);
  const qty = lines.find((l) => l.slug === slug)?.qty ?? 0;
  const soldOut = stock <= 0;

  useEffect(() => {
    const target = document.querySelector(".pd__info .buy");
    if (!target || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setShow(!entry.isIntersecting), { rootMargin: "0px 0px -40px 0px" });
    io.observe(target);
    return () => io.disconnect();
  }, []);

  return (
    <div className={show ? "sbuy is-on" : "sbuy"} aria-hidden={!show} inert={!show}>
      <div className="sbuy__info">
        <b className="sbuy__name">{name}</b>
        <span className="sbuy__price">
          {formatINR(price)}
          {mrp && mrp > price ? <s>{formatINR(mrp)}</s> : null}
        </span>
      </div>
      {soldOut ? (
        <span className="sbuy__out">Sold out</span>
      ) : qty > 0 ? (
        <button type="button" className="btn btn-ghost" onClick={openCart}>
          In bag ({qty}) · View
        </button>
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => add(slug, 1)}>
          Add to bag
        </button>
      )}
    </div>
  );
}
