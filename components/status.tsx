const STEP_LABELS: Record<string, string> = {
  queued: "Menunggu antrean",
  transcribe: "Transkripsi & pemisahan pembicara",
  store_transcript: "Menyimpan transkrip",
  summarize: "Membuat rangkuman",
};

export function stepLabel(step: string | null) {
  return (step && STEP_LABELS[step]) ?? "Memproses";
}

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
