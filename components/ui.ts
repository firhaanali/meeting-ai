const base =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors duration-150 ease-out disabled:pointer-events-none";

export const buttonPrimary = `${base} h-9 px-4 bg-fg text-bg hover:bg-fg/85 disabled:bg-raised disabled:text-fg3`;
export const buttonSecondary = `${base} h-9 px-3 border border-line bg-card text-fg hover:bg-raised disabled:text-fg3`;
export const buttonGhost = `${base} h-8 px-2 text-fg2 hover:bg-raised hover:text-fg disabled:opacity-50`;
export const buttonSmall = "h-8 px-3 text-[13px]";

export const input =
  "h-9 w-full min-w-0 rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition-colors duration-150 placeholder:text-fg3 focus:border-accent";

export const card = "rounded-2xl border border-line bg-card";

export const speakerColor = (index: number) => `var(--sp-${((Math.max(index, 1) - 1) % 8) + 1})`;
