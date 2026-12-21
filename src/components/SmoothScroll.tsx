"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import "./smooth-scroll.css";

const REVEAL_SELECTOR =
  ".section__head, .pcard, .step, .rcard, .jcard, .split__copy, .cta-band, .mini-steps li, .consult .card, .values-grid li, .contact__list li, .advisor";

// Scale values must match smooth-scroll.css so every image keeps headroom and no edge ever shows.
const PARALLAX = [
  { selector: ".hero__media", scale: 1.08, speed: 0.12, anchor: "top" as const },
  { selector: ".split__media", scale: 1.1, speed: 0.12, anchor: "center" as const },
];

type Layer = { el: HTMLElement; top: number; height: number; max: number; speed: number; anchor: "top" | "center"; last: number };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function SmoothScroll() {
  const pathname = usePathname();
  const lenisRef = useRef<Lenis | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const refreshRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const wide = window.matchMedia("(min-width: 761px)");

    // lerp 0.1 is Lenis's tuned default: smooth but responsive. 1:1 wheel speed so it never feels sluggish.
    // Touch stays native (syncTouch off), which is what feels right on iPhone, iPad and Android.
    const lenis = new Lenis({
      lerp: 0.1,
      wheelMultiplier: 1,
      smoothWheel: true,
      syncTouch: false,
      autoRaf: true,
      anchors: { offset: -96 },
      // Let inner scroll areas (mobile menu, text boxes, wide tables) scroll on their own.
      prevent: (node: HTMLElement) => node.matches(".drawer, .drawer__nav, textarea, select, .table-wrap"),
    });

    let layers: Layer[] = [];
    let vh = window.innerHeight;

    // All layout reads happen here, once per resize or route change, never inside the scroll loop.
    const measure = () => {
      vh = window.innerHeight;
      const y = window.scrollY;
      layers.forEach((l) => l.el.style.removeProperty("--py"));
      layers = [];
      if (wide.matches) {
        PARALLAX.forEach(({ selector, scale, speed, anchor }) => {
          document.querySelectorAll<HTMLElement>(selector).forEach((box) => {
            const img = box.querySelector<HTMLElement>("img");
            if (!img) return;
            const rect = box.getBoundingClientRect();
            const max = Math.max(0, (rect.height * (scale - 1)) / 2 - 2);
            layers.push({ el: img, top: rect.top + y, height: rect.height, max, speed, anchor, last: Number.NaN });
          });
        });
      }
      render(lenis.scroll, lenis.limit);
    };

    // Writes only, no DOM reads, so the browser never has to re-calculate layout mid-frame.
    const render = (scroll: number, limit: number) => {
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${limit > 0 ? clamp(scroll / limit, 0, 1) : 0})`;
      }
      for (const l of layers) {
        if (l.top > scroll + vh + 80 || l.top + l.height < scroll - 80) continue;
        const raw = l.anchor === "top" ? (scroll - l.top) * l.speed : (scroll + vh / 2 - (l.top + l.height / 2)) * l.speed;
        const shift = Math.round(clamp(raw, l.anchor === "top" ? 0 : -l.max, l.max) * 10) / 10;
        if (shift !== l.last) {
          l.el.style.setProperty("--py", `${shift}px`);
          l.last = shift;
        }
      }
    };

    lenis.on("scroll", (l: Lenis) => render(l.scroll, l.limit));

    let raf = 0;
    const refresh = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        lenis.resize();
        measure();
      });
    };

    const onLock = (e: Event) => {
      if ((e as CustomEvent<boolean>).detail) lenis.stop();
      else lenis.start();
    };

    const ro = new ResizeObserver(refresh);
    const main = document.getElementById("main");
    if (main) ro.observe(main);
    window.addEventListener("resize", refresh);
    window.addEventListener("load", refresh);
    window.addEventListener("kc:scroll-lock", onLock);
    wide.addEventListener("change", refresh);

    lenisRef.current = lenis;
    refreshRef.current = refresh;
    refresh();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", refresh);
      window.removeEventListener("load", refresh);
      window.removeEventListener("kc:scroll-lock", onLock);
      wide.removeEventListener("change", refresh);
      layers.forEach((l) => l.el.style.removeProperty("--py"));
      lenis.destroy();
      lenisRef.current = null;
      refreshRef.current = () => {};
    };
  }, []);

  useEffect(() => {
    // New page: stop any glide still running from the last page, start at the top, re-measure.
    const lenis = lenisRef.current;
    if (lenis && !window.location.hash) lenis.scrollTo(0, { immediate: true, force: true });
    refreshRef.current();

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const nodes = Array.from(document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    if (!nodes.length) return;

    const vh = window.innerHeight || 800;
    const pending: HTMLElement[] = [];

    nodes.forEach((el, idx) => {
      const rect = el.getBoundingClientRect();
      if (rect.top > vh * 0.94) {
        el.classList.add("reveal-ready");
        el.style.setProperty("--reveal-delay", `${(idx % 4) * 60}ms`);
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
            entry.target.classList.add("is-revealed");
            io.unobserve(entry.target);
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
