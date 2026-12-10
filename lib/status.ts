const STEP_LABELS: Record<string, string> = {
  queued: "Menunggu antrean",
  transcribe: "Transkripsi & pemisahan pembicara",
  store_transcript: "Menyimpan transkrip",
  summarize: "Membuat rangkuman",
};

export function stepLabel(step: string | null) {
  return (step && STEP_LABELS[step]) ?? "Memproses";
}
