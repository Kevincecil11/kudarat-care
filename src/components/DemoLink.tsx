import Link from "next/link";
import type { ComponentProps } from "react";
import { isRouteEnabled } from "@/lib/demo";

type Props = Omit<ComponentProps<typeof Link>, "href"> & {
  href: string;
  lockedTitle?: string;
};

export function DemoLink({ href, children, className, lockedTitle = "In progress", ...rest }: Props) {
  if (isRouteEnabled(href)) {
    return (
      <Link href={href} className={className} {...rest}>
        {children}
      </Link>
    );
  }
  const merged = className ? `${className} is-locked` : "is-locked";
  return (
    <span
      className={merged}
      aria-disabled="true"
      aria-label={rest["aria-label"]}
      aria-hidden={rest["aria-hidden"]}
      title={lockedTitle}
    >
      {children}
    </span>
  );
}
