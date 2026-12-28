"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CartLine, Product } from "@/lib/types";

type DetailedLine = { product: Product; qty: number; lineTotal: number };

type CartContextValue = {
  products: Product[];
  lines: CartLine[];
  detailed: DetailedLine[];
  count: number;
  subtotal: number;
  ready: boolean;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  add: (slug: string, qty?: number, opts?: { silent?: boolean }) => void;
  setQty: (slug: string, qty: number) => void;
  remove: (slug: string) => void;
  clear: () => void;
  notify: (message: string) => void;
};

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "kc_cart_v1";
// Matches the per-product cap the checkout server enforces.
const MAX_PER_ITEM = 50;

const capFor = (product: Product) => Math.max(1, Math.min(MAX_PER_ITEM, product.stock));

export function CartProvider({ products, children }: { products: Product[]; children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Restore the saved bag, keeping only whole quantities for products that still exist, one line per product.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        const restored: CartLine[] = [];
        for (const item of parsed as Array<{ slug?: unknown; qty?: unknown } | null>) {
          const slug = typeof item?.slug === "string" ? item.slug : null;
          const qty = typeof item?.qty === "number" && Number.isFinite(item.qty) ? Math.floor(item.qty) : 0;
          const product = slug ? products.find((p) => p.slug === slug) : undefined;
          if (!product || qty < 1 || restored.some((l) => l.slug === product.slug)) continue;
          restored.push({ slug: product.slug, qty: Math.min(qty, capFor(product)) });
        }
        setLines(restored);
      }
    } catch {
      /* storage unavailable or corrupted */
    }
    setReady(true);
  }, [products]);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      /* storage unavailable */
    }
  }, [lines, ready]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  // A normal add opens the slide-out bag so the shopper sees the item, quantity and running total.
  // Silent adds (quantity steppers, Buy now) just update the numbers.
  const add = useCallback(
    (slug: string, qty = 1, opts?: { silent?: boolean }) => {
      const product = products.find((p) => p.slug === slug);
      if (!product) {
        // A product published after this page loaded: a refresh picks it up.
        notify("This item is brand new. Refresh the page to add it to your bag.");
        return;
      }
      if (product.stock <= 0) return;
      const n = Math.max(1, Math.floor(qty));
      setLines((prev) => {
        const existing = prev.find((l) => l.slug === slug);
        if (existing) return prev.map((l) => (l.slug === slug ? { ...l, qty: Math.min(capFor(product), l.qty + n) } : l));
        return [...prev, { slug, qty: Math.min(capFor(product), n) }];
      });
      if (!opts?.silent) setIsOpen(true);
    },
    [products, notify],
  );

  const setQty = useCallback(
    (slug: string, qty: number) => {
      const product = products.find((p) => p.slug === slug);
      if (!product) return;
      const n = Math.floor(qty);
      setLines((prev) =>
        n <= 0 ? prev.filter((l) => l.slug !== slug) : prev.map((l) => (l.slug === slug ? { ...l, qty: Math.min(capFor(product), n) } : l)),
      );
    },
    [products],
  );

  const remove = useCallback((slug: string) => setLines((prev) => prev.filter((l) => l.slug !== slug)), []);
  const clear = useCallback(() => setLines([]), []);

  const value = useMemo<CartContextValue>(() => {
    const detailed = lines
      .map((l) => {
        const product = products.find((p) => p.slug === l.slug);
        return product ? { product, qty: l.qty, lineTotal: product.price * l.qty } : null;
      })
      .filter((x): x is DetailedLine => x !== null);
    return {
      products,
      lines,
      detailed,
      count: detailed.reduce((n, l) => n + l.qty, 0),
      subtotal: detailed.reduce((n, l) => n + l.lineTotal, 0),
      ready,
      isOpen,
      openCart,
      closeCart,
      add,
      setQty,
      remove,
      clear,
      notify,
    };
  }, [lines, products, ready, isOpen, openCart, closeCart, add, setQty, remove, clear, notify]);

  return (
    <CartContext.Provider value={value}>
      {children}
      <div className={toast ? "toast is-on" : "toast"} role="status" aria-live="polite">
        {toast}
      </div>
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
