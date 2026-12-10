import { stepLabel } from "@/lib/status";

export function StatusBadge({ status, step }: { status: string; step: string | null }) {
  const dot: Record<string, string> = {
    done: "bg-positive",
    failed: "bg-negative",
    processing: "bg-warning",
    uploaded: "bg-fg3",
  };
  const label = status === "done" ? "Selesai" : status === "failed" ? "Gagal" : stepLabel(step);
  return (
    <span
      className={`inline-flex items-center gap-2 text-[13px] ${status === "failed" ? "text-negative" : "text-fg2"}`}
    >
      <span className={`size-1.5 rounded-full ${dot[status] ?? dot.uploaded}`} />
      {label}
    </span>
  );
}
