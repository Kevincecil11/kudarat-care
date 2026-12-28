"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { nav } from "@/lib/site";
import { useCart } from "./cart/CartProvider";
import { Brand } from "./Brand";
import { DemoLink } from "./DemoLink";
import { Icon } from "./Icon";

export function Header() {
  const pathname = usePathname() || "/";
  const { count, openCart } = useCart();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/") || (href === "/shop" && pathname.startsWith("/products"));

  // The search icon opens the shop and puts the cursor straight in its search box.
  const focusShopSearch = () => {
    const onShop = pathname === "/shop";
    const stale = onShop ? null : document.querySelector(".search input");
    let tries = 0;
    const tick = () => {
      const input = document.querySelector<HTMLInputElement>(".search input");
      if (input && input !== stale) {
        input.focus();
        return;
      }
      if (++tries < 30) window.setTimeout(tick, 80);
    };
    if (onShop) tick();
    else window.setTimeout(tick, 80);
  };

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.dispatchEvent(new CustomEvent("kc:scroll-lock", { detail: true }));
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const menuButton = menuRef.current;
    return () => {
      document.body.style.overflow = prevOverflow;
      window.dispatchEvent(new CustomEvent("kc:scroll-lock", { detail: false }));
      window.removeEventListener("keydown", onKey);
      menuButton?.focus();
    };
  }, [open]);

  return (
    <header className={scrolled ? "hdr is-scrolled" : "hdr"}>
      <div className="wrap hdr__in">
        <button
          ref={menuRef}
          type="button"
          className="icon-btn hdr__menu"
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen(true)}
        >
          <Icon name="menu" size={22} />
        </button>
        <DemoLink href="/" className="hdr__brand" aria-label="KudaratCare home">
          <Brand />
        </DemoLink>
        <nav className="nav" aria-label="Main">
          {nav.map((item) => (
            <DemoLink key={item.href} href={item.href} className={isActive(item.href) ? "is-active" : undefined} aria-current={isActive(item.href) ? "page" : undefined}>
              {item.label}
            </DemoLink>
          ))}
        </nav>
        <div className="hdr__actions">
          <DemoLink href="/shop" className="icon-btn hdr__search" aria-label="Search products" onClick={focusShopSearch}>
            <Icon name="search" />
          </DemoLink>
          <DemoLink href="/account" className="icon-btn hdr__account" aria-label="Your account">
            <Icon name="user" />
          </DemoLink>
          <button type="button" className="icon-btn" aria-label={`Open bag, ${count} item${count === 1 ? "" : "s"}`} aria-haspopup="dialog" onClick={openCart}>
            <Icon name="bag" />
            {count > 0 ? (
              <span key={count} className="badge is-bump">
                {count}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      <div className={open ? "scrim is-on" : "scrim"} onClick={() => setOpen(false)} aria-hidden="true" />
      <div id="mobile-menu" className={open ? "drawer is-on" : "drawer"} role="dialog" aria-modal="true" aria-label="Menu" inert={!open}>
        <div className="drawer__hd">
          <Brand compact />
          <button ref={closeRef} type="button" className="icon-btn" aria-label="Close menu" onClick={() => setOpen(false)}>
            <Icon name="close" size={22} />
          </button>
        </div>
        <nav className="drawer__nav" aria-label="Mobile" data-lenis-prevent>
          {[{ href: "/", label: "Home" }, ...nav, { href: "/reviews", label: "Reviews" }, { href: "/bulk-orders", label: "Bulk & consultants" }].map((item) => (
            <DemoLink key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}>
              {item.label}
              <Icon name="arrow" size={18} />
            </DemoLink>
          ))}
        </nav>
        <div className="drawer__ft">
          <DemoLink href="/account" className="btn btn-primary btn-block">
            My account
          </DemoLink>
        </div>
      </div>
    </header>
  );
}
