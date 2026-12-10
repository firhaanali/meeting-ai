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
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-2 px-4 sm:flex-nowrap sm:gap-6 sm:px-6">
        <Link href="/" className="flex h-14 items-center gap-2.5">
          <Mark />
          <span className="text-[15px] font-semibold">Meeting AI</span>
        </Link>
        {/* Phones get the links on their own row so every section stays reachable. */}
        <div className="order-last -mx-2.5 flex-[1_0_calc(100%+20px)] overflow-x-auto pb-2 sm:order-none sm:mx-0 sm:flex-none sm:pb-0">
          <Suspense fallback={<NavList pathname={null} />}>
            <NavLinks />
          </Suspense>
        </div>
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
