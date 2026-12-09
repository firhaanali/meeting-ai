import { z } from "zod";
import { chatJson, type LlmResult } from "@/lib/llm";

// Plain number (no min/max keywords) for broad structured-output support; unknown IDs are dropped after parsing.
const ref = { segment_id: z.number() };

export const SummarySchema = z.strictObject({
  title_suggestion: z.string(),
  overview: z.string(),
  key_points: z.array(z.strictObject({ text: z.string(), ...ref })),
  decisions: z.array(z.strictObject({ text: z.string(), ...ref })),
  action_items: z.array(
    z.strictObject({ task: z.string(), owner: z.string().nullable(), due: z.string().nullable(), ...ref }),
  ),
  open_questions: z.array(z.strictObject({ text: z.string(), ...ref })),
});

export type Summary = z.infer<typeof SummarySchema>;

const summaryJsonSchema = z.toJSONSchema(SummarySchema) as Record<string, unknown>;
delete summaryJsonSchema.$schema;

export type TranscriptLine = { seq: number; startMs: number; speaker: string; text: string };

const SYSTEM_PROMPT = `Kamu adalah notulis meeting yang teliti. Kamu menerima transkrip meeting dengan format:
[#<segment_id> mm:ss] <Nama pembicara>: <kalimat>

Buat rangkuman terstruktur sesuai JSON schema. Aturan:
- Tulis dalam bahasa yang dipakai di meeting (default Bahasa Indonesia).
- overview: 2-4 kalimat inti meeting.
- key_points: poin penting yang dibahas. decisions: hanya keputusan yang benar-benar disepakati.
- action_items: semua tindak lanjut yang disepakati, diminta, atau dijanjikan — termasuk yang diucapkan santai/tersirat, misalnya "tolong kirim ke grup", "nanti dikirim aja", "coba dibikinin script", "kita ajukan lagi", "set meeting minggu depan". Tulis task sebagai kalimat perintah yang jelas dan mandiri. owner: orang yang diminta atau yang menyanggupi, memakai nama pembicara persis seperti di transkrip atau nama orang yang disebut; jika tidak jelas isi null. due: tenggat yang disebut (mis. "minggu depan", "Jumat"); jika tidak ada, null.
- open_questions: pertanyaan atau isu yang belum terjawab.
- segment_id: ID segmen (angka setelah #) tempat hal tersebut dibahas. Wajib memakai ID yang ada di transkrip.
- Nama pembicara yang diakhiri "?" adalah dugaan sistem; tulis apa adanya (dengan "?") dan jangan anggap pasti. "Tidak jelas" berarti suara campuran.
- Jangan mengarang informasi yang tidak ada di transkrip. Daftar boleh kosong.`;

const MERGE_PROMPT = `Kamu menerima beberapa rangkuman parsial (JSON) dari bagian-bagian berurutan satu meeting yang sama.
Gabungkan menjadi satu rangkuman final sesuai JSON schema: hilangkan duplikasi, pertahankan segment_id asli, tulis overview untuk keseluruhan meeting.
Jangan menambah informasi yang tidak ada di rangkuman parsial.`;

export function formatTranscript(lines: TranscriptLine[]) {
  return lines
    .map((l) => {
      const total = Math.floor(l.startMs / 1000);
      const clock = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
      return `[#${l.seq} ${clock}] ${l.speaker}: ${l.text}`;
    })
    .join("\n");
}

export function chunkTranscript(lines: TranscriptLine[], maxChars: number, windowMs = 15 * 60 * 1000) {
  if (formatTranscript(lines).length <= maxChars) return [lines];
  const chunks: TranscriptLine[][] = [];
  for (const line of lines) {
    const index = Math.floor(line.startMs / windowMs);
    (chunks[index] ??= []).push(line);
  }
  return chunks.filter(Boolean);
}

export type SummaryCall = { summary: Summary; usage: Omit<LlmResult, "content"> };

async function requestSummary(system: string, user: string, validIds: Set<number>): Promise<SummaryCall> {
  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await chatJson({ system, user, schemaName: "meeting_summary", schema: summaryJsonSchema });
    try {
      const parsed = SummarySchema.parse(JSON.parse(result.content));
      const keep = <T extends { segment_id: number }>(items: T[]) => items.filter((i) => validIds.has(i.segment_id));
      const summary: Summary = {
        ...parsed,
        key_points: keep(parsed.key_points),
        decisions: keep(parsed.decisions),
        action_items: keep(parsed.action_items),
        open_questions: keep(parsed.open_questions),
      };
      const { model, promptTokens, completionTokens, costUsd } = result;
      return { summary, usage: { model, promptTokens, completionTokens, costUsd } };
    } catch (err) {
      lastError = (err as Error).message;
    }
  }
  throw new Error(`LLM returned invalid summary JSON 3 times: ${lastError}`);
}

export function summarizeLines(lines: TranscriptLine[]) {
  return requestSummary(SYSTEM_PROMPT, formatTranscript(lines), new Set(lines.map((l) => l.seq)));
}

export function mergeSummaries(partials: Summary[], validIds: Set<number>) {
  return requestSummary(MERGE_PROMPT, JSON.stringify(partials), validIds);
}
