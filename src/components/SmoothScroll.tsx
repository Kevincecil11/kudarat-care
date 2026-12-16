"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";

const REVEAL_SELECTOR = ".section__head, .pcard, .step, .rcard, .jcard, .split__copy, .cta-band, .mini-steps li, .consult .card";

export function SmoothScroll() {
  const pathname = usePathname();
  const lenisRef = useRef<Lenis | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const lenis = new Lenis({
      lerp: 0.075,
      wheelMultiplier: 0.85,
      smoothWheel: true,
      touchMultiplier: 1.4,
      autoRaf: true,
      anchors: { offset: -96 },
    });

    const updateScrollFx = (scrollY: number, limit: number) => {
      const progress = limit > 0 ? Math.min(1, Math.max(0, scrollY / limit)) : 0;
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${progress})`;
      }

      const vh = window.innerHeight || 800;
      const heroImg = document.querySelector<HTMLElement>(".hero__media img");
      if (heroImg && scrollY < vh * 1.4) {
        const shift = Math.min(48, scrollY * 0.08);
        heroImg.style.transform = `translate3d(0, ${shift.toFixed(2)}px, 0) scale(1.06)`;
      }

      document.querySelectorAll<HTMLElement>(".split__media").forEach((box) => {
        const img = box.querySelector<HTMLElement>("img");
        if (!img) return;
        const rect = box.getBoundingClientRect();
        if (rect.bottom < -60 || rect.top > vh + 60) return;
        const norm = (rect.top + rect.height * 0.5 - vh * 0.5) / vh;
        const shift = Math.max(-28, Math.min(28, norm * -36));
        img.style.transform = `translate3d(0, ${shift.toFixed(2)}px, 0) scale(1.08)`;
      });
    };

    lenis.on("scroll", ({ scroll, limit }) => {
      updateScrollFx(scroll, limit);
    });

    const onLock = (e: Event) => {
      const locked = (e as CustomEvent<boolean>).detail;
      if (locked) lenis.stop();
      else lenis.start();
    };
    window.addEventListener("kc:scroll-lock", onLock);

    lenisRef.current = lenis;
    updateScrollFx(window.scrollY, document.documentElement.scrollHeight - window.innerHeight);

    return () => {
      window.removeEventListener("kc:scroll-lock", onLock);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    lenisRef.current?.scrollTo(0, { immediate: true });
    if (progressRef.current) progressRef.current.style.transform = "scaleX(0)";

    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const nodes = Array.from(document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    if (!nodes.length) return;

    const vh = window.innerHeight || 800;
    const pending: HTMLElement[] = [];

    nodes.forEach((el, idx) => {
      const rect = el.getBoundingClientRect();
      if (rect.top > vh * 0.94) {
        el.classList.add("reveal-ready");
        el.style.setProperty("--reveal-delay", `${(idx % 4) * 65}ms`);
        pending.push(el);
      } else {
        el.classList.remove("reveal-ready");
        el.classList.add("is-revealed");
      }
    });

    if (!pending.length) return;

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const target = entry.target as HTMLElement;
            target.classList.add("is-revealed");
            io.unobserve(target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -36px 0px" },
    );

    pending.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pathname]);

  return <div ref={progressRef} className="scroll-progress" aria-hidden="true" />;
}
