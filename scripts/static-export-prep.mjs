// The GitHub Pages preview is a static export, which must prebuild every page.
// So for that build only, `dynamicParams = true` is flipped to false.
// Vercel builds skip this: there, products and articles added in the admin render on first visit.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

if (process.env.STATIC_EXPORT !== "1") process.exit(0);

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const from = "export const dynamicParams = true";
let changed = 0;
for (const file of walk("src/app")) {
  if (!/\.(t|j)sx?$/.test(file)) continue;
  const src = readFileSync(file, "utf8");
  if (!src.includes(from)) continue;
  writeFileSync(file, src.replaceAll(from, "export const dynamicParams = false"));
  changed++;
}
console.log(`[static-export-prep] dynamicParams set to false in ${changed} file(s)`);
