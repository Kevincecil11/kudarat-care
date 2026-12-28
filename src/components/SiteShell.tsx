import type { ReactNode } from "react";
import type { Product } from "@/lib/types";
import { CartProvider } from "./cart/CartProvider";
import { CartDrawer } from "./cart/CartDrawer";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { SmoothScroll } from "./SmoothScroll";
import "./ux-fixes.css";

export function SiteShell({ products, children }: { products: Product[]; children: ReactNode }) {
  return (
    <CartProvider products={products}>
      <SmoothScroll />
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <Footer />
      <CartDrawer />
    </CartProvider>
  );
}
