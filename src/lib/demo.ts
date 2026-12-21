// Staged demo mode: keep Home, Shop (categories and product pages), Consult a Doctor,
// Journal (and articles), KC Circle Rewards, About, and Contact clickable.
// Flip DEMO_20_MODE to false when ready to unlock all remaining pages.
export const DEMO_20_MODE = true;

const ENABLED_PREFIXES = ["/shop", "/products", "/consult", "/journal", "/rewards", "/about", "/contact"];

export function isRouteEnabled(href: string): boolean {
  if (!DEMO_20_MODE) return true;
  if (href === "/" || href.startsWith("/#") || href.startsWith("#")) return true;
  const clean = href.split(/[?#]/)[0];
  return ENABLED_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}
