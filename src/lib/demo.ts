// 20% demo mode: keep Home, Shop (including categories and product pages), and Consult a Doctor clickable.
// Flip DEMO_20_MODE to false when ready to unlock all completed pages.
export const DEMO_20_MODE = true;

const ENABLED_PREFIXES = ["/shop", "/products", "/consult"];

export function isRouteEnabled(href: string): boolean {
  if (!DEMO_20_MODE) return true;
  if (href === "/" || href.startsWith("/#") || href.startsWith("#")) return true;
  const clean = href.split(/[?#]/)[0];
  return ENABLED_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}
