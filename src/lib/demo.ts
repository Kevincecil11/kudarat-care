// Staged demo mode is OFF: the client has paid, so every page is live.
// Set DEMO_20_MODE back to true (and edit ENABLED_PREFIXES) only if a page needs to be hidden again.
export const DEMO_20_MODE = false;

const ENABLED_PREFIXES = ["/shop", "/products", "/consult", "/journal", "/rewards", "/about", "/contact"];

export function isRouteEnabled(href: string): boolean {
  if (!DEMO_20_MODE) return true;
  if (href === "/" || href.startsWith("/#") || href.startsWith("#")) return true;
  const clean = href.split(/[?#]/)[0];
  return ENABLED_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}
