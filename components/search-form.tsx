import { Search } from "lucide-react";
import { input } from "@/components/ui";

export function SearchForm({ defaultValue = "", autoFocus = false }: { defaultValue?: string; autoFocus?: boolean }) {
  return (
    <form action="/search" role="search" className="relative">
      <Search size={16} strokeWidth={1.5} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg3" />
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        minLength={2}
        maxLength={100}
        required
        placeholder="Cari di judul dan transkrip"
        aria-label="Cari meeting"
        className={`${input} pl-9`}
      />
    </form>
  );
}
