"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Meeting" },
  { href: "/tasks", label: "Tugas" },
  { href: "/persons", label: "Pembicara" },
  { href: "/vocabulary", label: "Kamus" },
];

export function NavLinks() {
  return <NavList pathname={usePathname()} />;
}

export function NavList({ pathname }: { pathname: string | null }) {
  return (
    <nav className="flex items-center gap-1">
      {LINKS.map(({ href, label }) => {
        const active =
          pathname !== null &&
          (href === "/" ? pathname === "/" || pathname.startsWith("/meetings") : pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex h-8 items-center rounded-lg px-2.5 text-sm sm:px-3 transition-colors duration-150 ${
              active ? "bg-raised font-medium text-fg" : "text-fg2 hover:text-fg"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
