import { LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { logoutAction } from "@/app/actions";
import { Mark } from "@/components/mark";
import { NavLinks, NavList } from "@/components/nav-links";
import { buttonGhost } from "@/components/ui";

export function Header() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4 sm:gap-6 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <Mark />
          <span className="hidden text-[15px] font-semibold sm:inline">Meeting AI</span>
        </Link>
        <Suspense fallback={<NavList pathname={null} />}>
          <NavLinks />
        </Suspense>
        <Link href="/settings" className={`${buttonGhost} ml-auto`} aria-label="Pengaturan">
          <Settings size={16} strokeWidth={1.5} />
          <span className="hidden sm:inline">Pengaturan</span>
        </Link>
        <form action={logoutAction}>
          <button className={buttonGhost} aria-label="Keluar">
            <LogOut size={16} strokeWidth={1.5} />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </form>
      </div>
    </header>
  );
}
