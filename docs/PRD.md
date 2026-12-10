# PRD — Meeting AI (Pencatat & Perangkum Rekaman Meeting)

| | |
|---|---|
| Versi | 2.1 — disinkronkan dengan implementasi |
| Tanggal | 2026-12-10 |
| Pemilik | Pengguna tunggal (pribadi) |
| Status | Berjalan — Fase 0–3 selesai, Fase 4 & 6 sebagian (lihat §14). Pekerjaan tertunda di `docs/BACKLOG.md` |

### Perubahan dari v1.0

| Area | v1.0 | v2.0 |
|---|---|---|
| Lokasi proses | Mac M1 lokal (harus menyala) | Cloud (Vercel) — Mac tidak terlibat |
| Transkripsi + diarization | mlx-whisper + pyannote lokal | API speech (vendor dipilih lewat uji di Fase 0) |
| Akses dari iPhone | Tailscale | URL HTTPS publik + autentikasi |
| Backend | Python FastAPI + worker | Next.js (TypeScript) + Vercel Workflow |
| Database / file | SQLite + folder lokal | Neon Postgres + Vercel Blob (private) |
| Privasi audio | Audio tidak keluar Mac | Audio dikirim ke vendor speech **tanpa retensi** |

Alasan: meeting tidak rutin (kadang-kadang, 1–2 jam), sehingga bayar-per-pemakaian di cloud lebih murah dan praktis dibanding menjaga Mac menyala atau mengelola GPU sendiri.

---

## 1. Latar Belakang & Tujuan

Saat ini meeting direkam dengan Voice Memos di iPhone. Untuk tahu isi meeting, rekaman harus diputar ulang dari awal — memakan waktu dan poin penting mudah terlewat.

Meeting AI adalah web app pribadi di cloud yang:

1. Menerima rekaman meeting (dari iPhone, Chrome, atau upload manual).
2. Membuat **transkrip lengkap** dengan label pembicara.
3. Membuat **rangkuman AI**: poin penting, keputusan, action item.
4. **Mengenali suara** orang yang sudah pernah diberi nama di meeting sebelumnya.

Merekam tetap memakai **Voice Memos** (tidak ada app perekam sendiri). App ini hanya memproses dan menampilkan hasil.

### Definisi sukses

- Setelah meeting, cukup baca rangkuman (< 2 menit) untuk tahu isi meeting, tanpa memutar ulang.
- Klik satu kalimat di transkrip → audio langsung lompat ke detik itu.
- Setelah 2–3 meeting dengan orang yang sama, nama orang itu muncul otomatis tanpa diberi label lagi.
- Rekaman 1 jam selesai diproses **< 10 menit** setelah upload selesai.

---

## 2. Scope

### Goals

| # | Goal |
|---|---|
| G1 | Upload audio (m4a/mp3/wav/webm) → transkrip + rangkuman |
| G2 | Kirim rekaman Voice Memos dari iPhone lewat Share Sheet (iOS Shortcut) |
| G3 | Diarization (pisah pembicara) + rename / merge pembicara secara manual |
| G4 | Voice library: suara yang sudah diberi nama dikenali otomatis di meeting berikutnya |
| G5 | PWA yang bisa di-install di iPhone untuk melihat rangkuman, transkrip, dan memutar audio |
| G6 | Chrome Extension untuk merekam meeting Google Meet / Zoom web di laptop pribadi |

### Non-goals (tidak dikerjakan di versi ini)

- Merekam / memproses Teams di **laptop kantor** (risiko kebijakan perusahaan & kebocoran data).
- Transkripsi real-time / live caption selama meeting berlangsung.
- Multi-user, sharing, kolaborasi.
- App iOS native atau publish ke App Store (rekaman iPhone memakai Voice Memos).
- Menjalankan model AI sendiri (GPU / self-hosted Whisper).
- Merekam Zoom **desktop app** secara langsung (diganti import file local recording Zoom — fase lanjutan).

### Anti-goals (dianggap gagal walau secara teknis jalan)

- Audio dikirim ke vendor yang **menyimpan atau melatih model** dengan data meeting.
- Transkrip dikirim ke LLM provider yang menyimpan/melatih data (wajib `data_collection: "deny"`).
- Audio, transkrip, atau voice sample bisa diakses tanpa login / token.
- Label pembicara yang **tidak yakin** ditampilkan seolah-olah pasti benar.
- Audio asli hilang / tertimpa karena proses gagal.
- Pipeline gagal di tengah dan harus diulang dari nol.

---

## 3. Constraint & Lingkungan

### 3.1 Vercel Hobby (gratis, untuk pemakaian pribadi non-komersial)

| Batas | Nilai | Dampak ke desain |
|---|---|---|
| Durasi function | Maks. **300 detik** per invocation | Tidak ada proses panjang di satu request. Pipeline memakai **Vercel Workflow** (step terpisah, durable) dan vendor speech yang **async + webhook** |
| Body request/response | Maks. **4,5 MB** | File audio **tidak lewat function** — upload langsung ke Vercel Blob; playback lewat URL sementara dari Blob |
| Region | 1 region | Function, database, dan storage di region yang sama: **Singapore** (`sin1` / AWS `ap-southeast-1`) |
| CPU / memori | 2 GB / 1 vCPU, tidak bisa diubah | Cukup — tidak ada pemrosesan audio berat di function |
| Kuota bulanan (Blob, Workflow, function) | Terbatas di Hobby | Dipantau di halaman Usage; lihat R5 |

Kuota Hobby dipakai bersama semua project di team yang sama.

### 3.2 Biaya

| Komponen | Model biaya |
|---|---|
| Vercel (hosting, function, Workflow, Blob) | Free tier Hobby |
| Neon Postgres | Free tier |
| API speech | Per jam audio — dicatat per meeting |
| OpenRouter | Per token — dicatat per rangkuman |

Target total < $10/bulan untuk ±6–12 jam audio per bulan. Semua biaya per meeting disimpan di database dan total bulanan ditampilkan di Settings.

### 3.3 Konfigurasi

Semua nama model dan vendor dari environment variable (`SPEECH_PROVIDER`, `OPENROUTER_MODEL`, dll.), tidak di-hardcode. Daftar lengkap ada di `.env.example`, termasuk `AUDIO_RETENTION_DAYS` (lama simpan audio), `SPEECH_CREDIT_USD` (kredit vendor yang ditampilkan di Pengaturan), dan `RESEND_API_KEY` + `NOTIFY_EMAIL` (email notifikasi gagal).

---

## 4. Arsitektur

```
┌─ iPhone ─────────────────┐     ┌─ Laptop ─────────────┐
│ Voice Memos → Share      │     │ Chrome Extension     │
│   → Shortcut             │     │ (Meet / Zoom web)    │
│ PWA (lihat hasil)        │     │ Browser (web app)    │
└───────────┬──────────────┘     └──────────┬───────────┘
            │ HTTPS (Bearer token / session cookie)
            ▼
┌──────────────────── Vercel (region sin1) ─────────────────────┐
│                                                                │
│  Next.js App (UI + API routes)                                 │
│     │ 1. /api/uploads/init → URL upload sementara              │
│     │ 2. client PUT file langsung ──────────► Vercel Blob      │
│     │ 3. /api/uploads/complete → start workflow   (private)    │
│     ▼                                                ▲         │
│  Vercel Workflow (durable, retry per step)           │         │
│     transcribe ── kirim URL audio sementara ─────────┼──┐      │
│        ⏸ tunggu webhook                              │  │      │
│     identify → summarize                             │  │      │
│     │                                                │  │      │
│     ▼                                                │  │      │
│  Neon Postgres (meeting, transkrip, voice library)   │  │      │
└──────────────────────────────────────────────────────┼──┼──────┘
                                                       │  ▼
                       OpenRouter (rangkuman) ◄────────┘  API speech (vendor)
                       hanya teks transkrip              audio → transkrip
                                                         + diarization, webhook balik
```

### 4.1 Pilihan teknologi

| Lapisan | Pilihan | Alasan |
|---|---|---|
| App (UI + API) | Next.js (App Router) + TypeScript + Tailwind | Satu project, satu deploy di Vercel; tidak perlu backend terpisah karena tidak ada ML lokal |
| Pipeline | Vercel Workflow (`"use workflow"` / `"use step"`) | Durable, retry per step, bisa menunggu webhook vendor tanpa function berjalan; tidak terkena batas 300 detik |
| Database | Neon Postgres (Vercel Marketplace) + Drizzle ORM | Serverless, free tier, `pg_trgm` untuk pencarian transkrip |
| Penyimpanan audio | Vercel Blob — store **private** | Upload langsung dari client (lewati batas 4,5 MB), akses hanya lewat URL sementara |
| Speech-to-text + diarization | API speech, di belakang interface `SpeechProvider` | Vendor dipilih lewat uji Fase 0 (lihat §6.1) |
| LLM rangkuman | OpenRouter (API kompatibel OpenAI), model via `OPENROUTER_MODEL` | Mudah ganti model; `data_collection: "deny"` |
| PWA | Web App Manifest Next.js (`app/manifest.ts`) | Installable di iPhone ("Add to Home Screen") |
| Chrome Extension | Manifest V3, `chrome.tabCapture` + offscreen document | Cara resmi merekam audio tab di MV3 |

### 4.2 Abstraksi provider

| Interface | Implementasi awal | Catatan |
|---|---|---|
| `SpeechProvider` | Vendor pemenang Fase 0 | `submit(audioUrl, options, webhookUrl)` + `parseResult(payload)` → segmen, kata, speaker, timestamp |
| `SpeakerEmbedder` | Tidak dibuat — identifier suara dari Speechmatics (lihat §7.4) | Identifier disimpan di `meeting_speakers.speaker_identifiers` |
| `LLMProvider` | `OpenRouterProvider` | — |

---

## 5. Alur Utama

### 5.1 iPhone — meeting tatap muka

1. Rekam dengan **Voice Memos** seperti biasa (layar boleh mati).
2. Setelah meeting: Voice Memos → **Share** → Shortcut **"Kirim ke Meeting AI"**.
3. Shortcut (header `Authorization: Bearer <api_token>`):
   1. `POST /api/uploads/init` (nama file, ukuran, judul opsional) → dapat `upload_url` + `upload_id`.
   2. `PUT` file ke `upload_url` (langsung ke Blob).
   3. `POST /api/uploads/complete` (`upload_id`) → meeting dibuat & diproses.
4. Shortcut menampilkan notifikasi "Terkirim, sedang diproses".
5. Hasil dilihat lewat PWA di iPhone atau browser mana pun.

Tidak butuh perangkat lain menyala. Kalau upload gagal (sinyal jelek), Shortcut menampilkan error; rekaman tetap aman di Voice Memos.

### 5.2 Laptop pribadi — meeting online (Google Meet / Zoom / Teams web)

1. Klik ikon extension → **Mulai rekam** di tab meeting (judul opsional).
2. Extension (`extension/`, Manifest V3) mengambil audio tab lewat `chrome.tabCapture` dan mikrofon lewat `getUserMedia` di offscreen document, lalu **menggabungkannya jadi satu rekaman mono** MP4/AAC 64 kbps (±30 MB per 2 jam).
3. Audio tab tetap diputar ke speaker/headphone (stream disambungkan ulang ke `AudioContext.destination`, karena `tabCapture` membisukan tab).
4. **Berhenti & kirim** → upload dengan alur init → PUT → complete yang sama (source `extension`). Rekaman otomatis berhenti dan dikirim jika tab meeting ditutup.
5. Pipeline sama dengan rekaman lain: Speechmatics memisahkan pembicara, voice library mengenali suara pengguna dan peserta yang sudah pernah diberi nama.

Izin mikrofon diminta sekali lewat halaman pengaturan extension, karena offscreen document tidak bisa menampilkan prompt izin. Jika mikrofon tidak diizinkan, perekaman tetap jalan dengan audio tab saja dan popup menampilkan peringatan. Disarankan memakai headphone agar suara peserta tidak terekam dua kali lewat mic.

Setiap potongan rekaman (10 detik) langsung disimpan ke IndexedDB extension. Jika Chrome crash, tertutup, atau extension dimuat ulang di tengah meeting, popup menampilkan **Ada rekaman yang belum terkirim** dengan pilihan **Kirim sekarang** atau **Buang**. Jika upload gagal, popup menawarkan **Coba kirim lagi**, **Unduh rekaman**, atau **Buang rekaman**. Data di IndexedDB dihapus setelah rekaman terkirim.

Hanya versi **web** yang bisa direkam (tab Chrome); aplikasi desktop Teams/Zoom tidak. Extension hanya dipakai di laptop pribadi.

**Beda dari rencana awal (stereo, kiri mic / kanan tab):** Speechmatics batch hanya mendukung diarization per-suara *atau* per-kanal, tidak keduanya. Mode per-kanal akan menggabungkan semua peserta remote jadi satu label, jadi rekaman digabung mono dan pengguna dikenali lewat voice library.

### 5.3 Upload manual

Drag & drop file audio di halaman web → alur init → PUT (presigned URL, langsung ke Blob) → complete yang sama dengan 5.1.

---

## 6. Pipeline Pemrosesan

Pipeline adalah satu **workflow** per meeting. Setiap step menyimpan hasilnya ke database dan bersifat idempoten: jika workflow dijalankan ulang, step yang hasilnya sudah ada dilewati — sehingga retry selalu **mulai dari step yang gagal**.

| # | Step | Input → Output | Catatan |
|---|---|---|---|
| 1 | `transcribe` | URL audio sementara → segmen + kata + label speaker + timestamp | Kirim ke vendor dengan `webhookUrl` dari `createWebhook()`; workflow **berhenti (tanpa biaya compute)** sampai vendor memanggil balik. Bahasa default `id`; kamus istilah dari halaman **Kamus** (tabel `vocabulary_terms`, dengan `sounds_like`) + nama orang di voice library dikirim sebagai `additional_vocab`. Untuk file stereo extension: mode multichannel |
| 2 | `store_transcript` | hasil vendor → `transcript_segments` + `meeting_speakers` | Segmen dipecah jika speaker berganti; tiap segmen punya ID urut |
| 3 | `identify` | identifier suara orang yang sudah dikonfirmasi → label cluster | Dikerjakan vendor di dalam step `transcribe` (speaker identification Speechmatics, §7.4); tidak ada step terpisah |
| 4 | `summarize` | transkrip berlabel → JSON rangkuman | Lihat §8 |

Status meeting: `uploaded → processing(<step>) → done | failed(<step>)`.

Kegagalan:

- Error sementara (timeout, 429, 5xx) → `RetryableError`, di-retry otomatis dengan backoff oleh Workflow.
- Error permanen (file rusak, format tidak didukung) → `FatalError`, status `failed` + pesan jelas.
- Selain menunggu webhook, status job dicek ke vendor setiap 2 menit; gagal jika belum selesai dalam 2 jam.
- Saat meeting gagal, email notifikasi dikirim (Resend) jika `RESEND_API_KEY` dan `NOTIFY_EMAIL` diisi. Gagal kirim email tidak memengaruhi pipeline.
- Tombol **Retry** di UI menjalankan ulang workflow; step yang sudah selesai dilewati.

Halaman detail meeting menampilkan step yang sedang berjalan. Transkrip boleh ditampilkan sebelum rangkuman selesai.

Setelah sebuah meeting selesai diproses, audio meeting lain yang berumur lebih dari `AUDIO_RETENTION_DAYS` (default 30 hari) dihapus dari Blob. Transkrip, rangkuman, dan hasil mentah vendor tetap disimpan. Pembersihan dijalankan saat ada meeting baru karena penyimpanan hanya bertambah saat upload.

### 6.1 Pemilihan vendor speech (Fase 0)

Uji 2–3 vendor dengan **2–3 rekaman nyata** (Voice Memos di ruang meeting, berbahasa Indonesia, campur istilah Inggris). Kriteria wajib:

| Kriteria | Keterangan |
|---|---|
| Kualitas bahasa Indonesia | Dinilai manual pada potongan transkrip yang sama |
| Diarization | Jumlah & pergantian pembicara masuk akal |
| Timestamp per kata | Dibutuhkan untuk seek & pemecahan segmen |
| Async + webhook, input berupa URL | Audio diambil vendor dari URL sementara, tidak lewat function |
| Tanpa retensi / tidak melatih data | Ada opsi atau kebijakan tertulis; data bisa dihapus lewat API |
| Multichannel | Untuk rekaman stereo extension (boleh menyusul di Fase 5) |
| Biaya per jam audio | Dicatat untuk perbandingan |

Keputusan vendor dicatat di §16.

---

## 7. Speaker Identification (Voice Library)

### 7.1 Konsep

- **Person**: orang yang sudah dikenal (nama, catatan). Satu person ditandai `is_owner` = pengguna sendiri.
- **Meeting speaker**: cluster suara di satu meeting (`A`, `B`, … dari vendor), bisa terhubung ke satu person.
- **Voice sample**: embedding suara seorang person dari satu meeting. Satu person punya banyak sample.

### 7.2 Algoritma pencocokan

1. Untuk setiap cluster di meeting baru, ambil potongan bicara ≥ 2 detik (maks. ~20 potongan terpanjang), hitung embedding, ambil rata-rata → **embedding cluster**.
2. Bandingkan dengan semua voice sample setiap person (cosine similarity via `pgvector`); skor person = rata-rata dari 3 sample termirip.
3. Penugasan unik: satu person hanya untuk satu cluster per meeting (greedy dari skor tertinggi).
4. Klasifikasi berdasarkan skor:

| Skor | Status | Tampilan UI |
|---|---|---|
| ≥ `MATCH_AUTO` | `auto` | Nama tampil biasa |
| `MATCH_SUGGEST` – `MATCH_AUTO` | `suggested` | Nama + tanda "?" — perlu konfirmasi |
| < `MATCH_SUGGEST` | `unknown` | "Pembicara 1/2/…" — minta diberi nama |

Nilai threshold **dikalibrasi di Fase 4** dengan rekaman nyata (bukan ditebak); disimpan di config. Kalibrasi memperhitungkan sumber rekaman (`ios_shortcut` vs `extension`), karena kemiripan suara antar-sumber cenderung lebih rendah.

### 7.3 Aksi pengguna di UI

| Aksi | Efek |
|---|---|
| Beri nama cluster (person baru / pilih yang ada) | Link cluster → person, status `confirmed`, embedding cluster disimpan sebagai voice sample baru |
| Konfirmasi saran | Status `suggested` → `confirmed`, simpan voice sample |
| Tolak saran | Lepas link, status kembali `unknown` |
| Merge 2 cluster | Untuk kasus 1 orang terpecah jadi 2 cluster: memberi nama yang sama ke dua cluster otomatis menggabungkannya (segmen dipindah, identifier suara digabung) |
| Ubah speaker satu segmen | Koreksi kalimat yang salah label |
| Hapus person | Hapus semua voice sample-nya (hak hapus data biometrik) |

Hanya cluster berstatus `confirmed` yang menambah voice sample — label `auto` yang belum dikonfirmasi tidak "mengajari" sistem, agar kesalahan tidak menumpuk.

### 7.4 Sumber embedding (diputuskan di Fase 4)

| Opsi | Cara | Pertimbangan |
|---|---|---|
| A. Fitur voiceprint vendor | Vendor menghasilkan embedding / voiceprint per speaker | Paling sederhana; embedding biometrik diproses vendor (harus tanpa retensi) |
| B. Hitung sendiri | Vercel Python Function: decode potongan audio + model embedding kecil (ONNX, CPU) | Kendali penuh; perlu memastikan muat dalam batas 300 detik dan ukuran bundle |

Pilih opsi A jika vendor Fase 0 mendukungnya dengan akurasi cukup; selain itu opsi B.

**Implementasi (2026-12-09): opsi A — Speechmatics speaker identification.** Identifier dari pembicara `confirmed` (maks. 5 per orang, 50 total, meeting terbaru dulu) dikirim sebagai `speakers` dengan label = `person.id`; cluster yang cocok kembali berlabel id tersebut dan disimpan sebagai `suggested` (vendor tidak memberi skor). Status tambahan `ignored` untuk suara campuran/tidak jelas — tidak pernah dipakai sebagai sampel. Batasan: Speechmatics tidak selalu memberi identifier (mis. cluster 337 detik tanpa identifier), sehingga sebagian orang baru bisa dikenali setelah muncul di beberapa meeting.

Kolom `embedding_model` disimpan di setiap voice sample. Jika sumber/model embedding diganti, sample lama tidak dipakai untuk pencocokan, dan tersedia aksi "hitung ulang embedding" dari audio meeting lama.

---

## 8. Rangkuman AI

### 8.1 Struktur output (JSON)

```json
{
  "title_suggestion": "string",
  "overview": "2-4 kalimat inti meeting",
  "key_points": [{ "text": "string", "segment_id": 123 }],
  "decisions": [{ "text": "string", "segment_id": 456 }],
  "action_items": [{ "task": "string", "owner": "nama | null", "due": "string | null", "segment_id": 789 }],
  "open_questions": [{ "text": "string", "segment_id": 1011 }]
}
```

- `segment_id` menunjuk ke segmen transkrip. Backend memetakannya ke `start_ms` yang pasti → bisa diklik untuk lompat ke audio. ID yang tidak ada di transkrip dibuang saat validasi.
- `owner` diisi dari nama pembicara yang sudah teridentifikasi; jika tidak jelas → `null` (tidak boleh mengarang).
- Bahasa output mengikuti bahasa meeting (default Indonesia).

### 8.2 Strategi

- Transkrip dikirim ke LLM dalam format `[#<segment_id> mm:ss] Nama: kalimat`.
- Model wajib punya context window **≥ 128k token** (teks Indonesia boros token; meeting 2 jam bisa > 60k token). Jika tetap melebihi batas: potong per ~15 menit → rangkum per potongan (step terpisah) → rangkum gabungan.
- Request memakai `response_format` JSON schema dengan `provider.require_parameters: true` dan `provider.data_collection: "deny"`. Output divalidasi dengan Zod; JSON tidak valid → retry maksimal 2x.
- Error jaringan / rate limit → `RetryableError` (retry otomatis dengan backoff); jika tetap gagal, step `summarize` berstatus `failed` dan bisa di-retry manual.
- Model, jumlah token, dan biaya per rangkuman disimpan di tabel `summaries`.
- Rangkuman bisa **di-generate ulang** (mis. setelah nama speaker diperbaiki); setiap versi disimpan.
- Action item bisa dicentang selesai (tabel `completed_action_items`, kunci = teks tugas yang dinormalisasi). Centang hilang jika teks tugas berubah setelah rangkuman dibuat ulang.

---

## 9. Data Model (Postgres)

```
app_user        (id, username, password_hash, created_at)
sessions        (id, user_id, token_hash, expires_at, created_at)    -- token acak, disimpan sebagai SHA-256
login_attempts  (id, ip, success, created_at)                        -- rate limit login
api_tokens      (id, name, token_hash, last_used_at, revoked_at, created_at)

meetings        (id, title, auto_title, source, recorded_at, duration_ms, status,
                 current_step, error, language, workflow_run_id, speech_cost_usd,
                 created_at, updated_at)
                 source ∈ {upload, ios_shortcut, extension}
                 status ∈ {uploaded, processing, done, failed}
                 auto_title = true sampai judul diubah pengguna (judul AI boleh menimpa)
                 keep_audio = true → audio tidak ikut dihapus otomatis

audio_files     (id, meeting_id, blob_pathname, content_type, size_bytes, channels, created_at)
                 row dihapus bersama file Blob saat audio melewati AUDIO_RETENTION_DAYS

speech_jobs     (id, meeting_id, provider, provider_job_id, status,
                 raw_result_pathname, created_at, finished_at)

persons         (id, name, notes, is_owner, created_at)

meeting_speakers(id, meeting_id, cluster_label, display_index, channel NULL,
                 person_id NULL, match_status, match_score NULL, speaker_identifiers NULL)
                 match_status ∈ {auto, suggested, confirmed, unknown, ignored}
                 speaker_identifiers = identifier suara dari vendor (pengganti tabel voice_samples)

transcript_segments (id, meeting_id, seq, meeting_speaker_id, start_ms, end_ms, text, words_json)
                     -- index GIN trigram (pg_trgm) pada text untuk pencarian

summaries       (id, meeting_id, version, llm_model, content_json,
                 prompt_tokens, completion_tokens, cost_usd, created_at)

vocabulary_terms        (id, term, sounds_like[], created_at)        -- halaman Kamus
completed_action_items  (meeting_id, task_key, created_at)            -- centang action item
```

### Penyimpanan file (Vercel Blob, private)

```
meetings/<meeting_id>/original.<ext>       # tidak pernah diubah / ditimpa
meetings/<meeting_id>/speech_result.json   # hasil mentah vendor (untuk reprocess tanpa bayar ulang)
```

Hapus meeting = hapus row database (cascade ke transkrip, pembicara, rangkuman, centang) + semua file Blob di `meetings/<meeting_id>/`. Data di vendor speech sudah dihapus segera setelah hasil diambil.

---

## 10. API

Hanya alur yang dipakai klien luar (Shortcut, extension) dan file audio yang berupa API route. Aksi dari web app (ubah judul, hapus meeting, beri nama pembicara, koreksi teks, kamus, token, centang tugas, generate ulang rangkuman) memakai **Server Actions** Next.js dengan cek login di setiap aksi.

| Method | Path | Fungsi | Auth |
|---|---|---|---|
| POST | `/api/uploads/init` | Validasi nama/ukuran/tipe → URL upload Blob sementara + `upload_id` + `complete_url` | Session / Bearer |
| POST | `/api/uploads/complete` | Verifikasi file di Blob → buat meeting + start workflow; respons selalu berisi `message` untuk notifikasi Shortcut | Session / Bearer |
| GET | `/api/meetings/{id}/audio` | Cek auth → redirect ke URL Blob sementara (Range/seek ditangani Blob) | Session / Bearer |
| GET | `/api/meetings/{id}/export` | Unduh rangkuman + transkrip sebagai Markdown | Session / Bearer |
| GET | `/api/health` | Health check | — |
| POST | `/.well-known/workflow/v1/webhook/{token}` | Callback vendor speech (dibuat `createWebhook()`, token acak per run) | Token di URL |

Batas upload: maks. 500 MB per file, dipaksa oleh presigned URL (ukuran & Content-Type per ekstensi). File yang ternyata bukan audio valid ditolak vendor speech → meeting `failed` dengan pesan jelas.

---

## 11. UI

| Halaman | Isi |
|---|---|
| **Meeting** (`/`) | Upload, kotak cari, daftar meeting (judul, tanggal, durasi, status progress) |
| **Detail meeting** | Judul (bisa diubah), unduh Markdown, hapus meeting. Rangkuman (overview, action item per PIC dengan centang, keputusan, poin penting, pertanyaan terbuka) + tombol salin format WhatsApp. Transkrip per pembicara dengan edit per kalimat. Panel pembicara (beri nama, konfirmasi saran, tandai tidak jelas, dengar contoh suara), panel ganti istilah, generate ulang rangkuman. Player audio + timeline per pembicara menempel di bawah; klik waktu → seek. Info sampai kapan audio disimpan, tombol **Simpan permanen** dan **Unduh audio** |
| **Tugas** | Semua action item dari semua meeting, per orang, tab Terbuka/Selesai, link ke kalimat sumber |
| **Cari** | Hasil pencarian judul + transkrip, kata yang cocok ditandai, link langsung ke kalimat |
| **Pembicara** | Voice library: daftar orang, ubah nama (otomatis merge jika nama sama), hapus |
| **Kamus** | Istilah yang sering salah dengar + "sering tertulis sebagai" |
| **Pengaturan** | Rekap biaya per bulan + sisa kredit Speechmatics, status & tes notifikasi email, API token, panduan membuat Shortcut |

PWA di iPhone: tampilan responsif, fokus baca rangkuman + transkrip + putar audio.

---

## 12. Keamanan & Privasi

App ini terbuka di internet publik, sehingga autentikasi menjadi pertahanan utama.

| Area | Ketentuan |
|---|---|
| Autentikasi web | Login username + password (argon2id); session cookie HttpOnly, Secure, SameSite=Lax, berlaku 30 hari; semua halaman & API wajib login kecuali `/login`, `/api/health`, dan webhook workflow. Username yang tidak ada tetap diverifikasi ke hash dummy agar waktu respons tidak membocorkan username |
| Rate limit login | Maks. 5 percobaan gagal per IP per 15 menit (tabel `login_attempts`) + Vercel Firewall: maks. 10 request `POST /login` per menit per IP. Password maks. 256 karakter |
| API token | Dibuat di Settings, ditampilkan **sekali**, disimpan sebagai hash, bisa di-revoke, `last_used_at` dicatat |
| Webhook vendor | URL dari `createWebhook()` memakai token acak per run; payload juga diverifikasi dengan signature vendor jika tersedia |
| Audio di Blob | Store **private**; tidak ada URL publik permanen. Akses hanya lewat URL sementara (berumur pendek) setelah cek auth |
| Rahasia | `OPENROUTER_API_KEY`, API key vendor speech, `RESEND_API_KEY` di Vercel Environment Variables; `.env.example` tanpa nilai. Session dan API token disimpan sebagai hash SHA-256 |
| Header keamanan | `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy: same-origin`, `Permissions-Policy` (kamera/mikrofon/lokasi mati), HSTS |
| Vendor speech | Audio dikirim lewat URL sementara; vendor wajib tanpa retensi / tidak melatih data; hapus data di vendor setelah hasil diterima jika API tersedia |
| OpenRouter | Hanya teks transkrip (+ nama pembicara). `provider.data_collection: "deny"` |
| Data biometrik | Voice sample = data biometrik (UU PDP No. 27/2022). Hapus person = hapus semua sample-nya. Minta persetujuan peserta sebelum merekam |
| Meeting rahasia | Meeting kantor yang rahasia sebaiknya tidak diproses lewat app ini |

---

## 13. Struktur Project

```
meeting-ai/
├── .github/workflows/ci.yml      # lint + typecheck + test setiap push
├── docs/
│   ├── PRD.md
│   └── BACKLOG.md                # pekerjaan tertunda
├── app/                          # Next.js App Router
│   ├── actions.ts                # Server Actions (semua cek login)
│   ├── login/
│   ├── meetings/[id]/
│   ├── tasks/  search/  persons/  vocabulary/  settings/
│   ├── api/                      # uploads, audio, health
│   └── manifest.ts               # PWA manifest
├── components/                   # UI (client & server components)
├── workflows/
│   ├── process-meeting.ts        # "use workflow"
│   └── steps.ts                  # "use step"
├── lib/
│   ├── db/                       # Drizzle schema + client
│   ├── auth.ts                   # session, login, API token
│   ├── blob.ts                   # presigned URL, hapus file, retensi audio
│   ├── email.ts                  # Resend
│   ├── speech/                   # SpeechProvider + Speechmatics
│   ├── summarizer.ts  llm.ts     # prompt, chunking, validasi Zod, OpenRouter
│   ├── transcript.ts             # token vendor → segmen
│   └── vocabulary.ts  voice-library.ts
├── extension/                    # Chrome extension MV3 (load unpacked)
├── tests/                        # node:test (npm test): logika inti + route upload (module mock)
├── drizzle/                      # migrasi SQL
├── scripts/create-user.mts
└── .env.example
```

Deploy: setiap push ke `main` di GitHub otomatis di-deploy ke production oleh Vercel.

---

## 14. Rencana Fase

| Fase | Isi | Selesai jika | Status (2026-12-10) |
|---|---|---|---|
| **0 — Validasi** | Uji vendor speech (§6.1) dengan rekaman nyata; uji Shortcut upload langsung ke Blob (init → PUT → complete) | Vendor terpilih & dicatat di §16; satu file Voice Memos berhasil di-upload dari Shortcut | Vendor: selesai (Speechmatics). Shortcut: API sudah diuji, belum diuji dari iPhone |
| **1 — Core** | Setup Next.js + Neon + Blob + Workflow, auth, upload web, workflow transcribe → summarize, halaman daftar & detail, audio player + seek | Upload 1 rekaman Voice Memos dari web → transkrip berlabel speaker + rangkuman | Selesai |
| **2 — iPhone** | API token, iOS Shortcut "Kirim ke Meeting AI", PWA installable | Dari Voice Memos → Share → hasil muncul di PWA | Kode selesai; menunggu uji di iPhone |
| **3 — Koreksi pembicara** | Rename / merge cluster, ubah speaker segmen, generate ulang rangkuman | Transkrip "siapa bicara apa" bisa dikoreksi | Selesai, plus koreksi teks & kamus istilah |
| **4 — Voice library** | Putuskan sumber embedding (§7.4), pencocokan, status auto/suggested/unknown, kalibrasi threshold | Meeting ke-3 dengan orang yang sama → nama muncul otomatis | Sebagian: identifier Speechmatics + status `suggested` berjalan; perlu lebih banyak meeting untuk menilai akurasi |
| **5 — Chrome Extension** | Rekam Meet/Zoom web, file stereo (mic + remote), multichannel | Meeting Google Meet terekam & diproses tanpa upload manual | Kode selesai & diuji otomatis di Chromium (rekam tab, upload, kirim ulang, unduh); menunggu uji di Google Meet sungguhan |
| **6 — Lanjutan** | Export, import local recording Zoom, tanya-jawab ke arsip meeting, hapus audio otomatis setelah N hari | Sesuai kebutuhan | Selesai: hapus audio otomatis (bisa dikecualikan per meeting lewat **Simpan permanen**, plus **Unduh audio**), import rekaman lokal Zoom lewat upload biasa (file `.m4a` audio-only), hapus & ubah judul meeting, salin rangkuman, unduh rangkuman + transkrip (Markdown), halaman Tugas, pencarian, rekap biaya, notifikasi email (menunggu kunci Resend). Belum: tanya-jawab |

Diarization sudah tersedia sejak Fase 1 karena disediakan vendor speech.

---

## 15. Risiko

| ID | Risiko | Dampak | Mitigasi | Priority |
|---|---|---|---|---|
| R1 | Audio dikirim ke vendor speech, transkrip ke OpenRouter | Risiko kerahasiaan isi meeting | Vendor tanpa retensi; `data_collection: "deny"`; hapus data di vendor; meeting rahasia tidak diproses | High |
| R2 | App terbuka di internet publik | Akses tidak sah ke rekaman & data biometrik | Semua endpoint wajib auth; Blob private + URL sementara; rate limit login; token bisa di-revoke | High |
| R3 | Kualitas transkrip bahasa Indonesia dari vendor kurang baik | Transkrip & rangkuman tidak akurat | Uji vendor dengan rekaman nyata di Fase 0; `SpeechProvider` memudahkan ganti vendor; glosarium istilah | Medium |
| R4 | Audio HP di ruang meeting: suara jauh pelan, bicara bersamaan | Transkrip & diarization kurang akurat | Saran penempatan HP di tengah meja; semua label bisa dikoreksi | Medium |
| R5 | Kuota Hobby (Blob storage, Workflow, function) habis — dipakai bersama project lain di team | Upload/proses gagal sampai kuota reset | Pantau halaman Usage; simpan hanya file asli (tanpa salinan); opsi hapus audio lama (Fase 6); upgrade Pro jika perlu | Medium |
| R6 | Salah kenali suara (suara mirip, kondisi/sumber rekaman berbeda) | Nama salah di transkrip & action item | Threshold konservatif, status `suggested`, hanya `confirmed` yang menambah sample, kalibrasi per sumber | Medium |
| R7 | Shortcut tidak bisa upload langsung ke Blob (header yang diwajibkan presigned PUT tidak bisa diset) | Fase 2 terhambat | Vercel Blob mendukung presigned PUT; diuji dengan Shortcut nyata di Fase 0. Alternatif: object storage lain dengan presigned PUT di belakang `lib/blob.ts` | Medium |
| R8 | Biaya vendor / OpenRouter membengkak | Biaya tak terduga | Catat biaya per meeting; total bulanan di Settings; set limit kredit di dashboard vendor & OpenRouter | Low |
| R9 | Playback WebM/Opus (extension) tidak didukung Safari iOS | Rekaman extension tidak bisa diputar di iPhone | Teratasi: extension merekam MP4/AAC (WebM dari MediaRecorder Chrome juga tidak menyimpan durasi sehingga tidak bisa di-seek) | Low |

---

## 16. Keputusan yang Dibuat (perlu dicek pengguna)

| Keputusan | Alasan |
|---|---|
| Proses di cloud (Vercel), bukan Mac lokal | Meeting tidak rutin; Mac tidak perlu menyala; bayar per pemakaian |
| API speech, bukan GPU self-hosted | Volume kecil → kompleksitas GPU (container, cold start) tidak sebanding |
| **Next.js full-stack (TypeScript)**, bukan FastAPI + Vite | Tanpa ML lokal, Python tidak lagi dibutuhkan; satu project & satu deploy; Vercel Workflow berbasis TypeScript |
| Vercel Workflow untuk pipeline | Batas 300 detik di Hobby; butuh retry per step & menunggu webhook vendor |
| Neon Postgres + Vercel Blob private | Serverless, free tier, `pgvector` untuk voice library |
| Region Singapore | Terdekat ke Indonesia; function, DB, dan storage satu region |
| Rekaman iPhone via **Voice Memos + Shortcut**, bukan PWA recorder | PWA iOS berhenti merekam saat layar mati; Voice Memos andal & gratis |
| Rangkuman merujuk `segment_id`, bukan timestamp | Timestamp dari LLM rawan meleset; ID segmen bisa divalidasi |
| Bahasa transkripsi default `id` | Meeting mayoritas bahasa Indonesia; bisa diubah per meeting |
| Hanya label `confirmed` yang menambah voice sample | Mencegah kesalahan identifikasi menumpuk |
| Vendor speech: **Speechmatics** `standard` + kamus istilah (halaman Kamus), region `eu1` — final (kredit gratis $100 ≈ 220 jam audio; bake-off 2026-12-09: `enhanced` lebih baik untuk nama/istilah Inggris tapi diarization lebih buruk dan +$0,30/jam; Soniox belum diuji karena tanpa saldo) | Satu-satunya kandidat dengan speaker identification bawaan (identifier suara disimpan di DB kita, dikirim ulang per job) + multichannel + webhook + hapus job via API; tidak melatih data secara default; ±$0,45/jam. Pembanding: Soniox (±$0,10/jam, klaim kuat di bahasa Indonesia, tanpa speaker identification) |
| Model rangkuman default: `deepseek/deepseek-v4.1-flash-1017` (OpenRouter) | Murah (±$0,001–0,005 per meeting 1 jam), context 1M, mendukung structured outputs di banyak provider sehingga tetap bisa dirutekan dengan `data_collection: "deny"`. Diganti lewat `OPENROUTER_MODEL` jika kualitas bahasa Indonesia kurang |
| Upload langsung ke Blob via **presigned PUT** (`issueSignedToken` + `presignUrl`) | Satu alur untuk web, Shortcut, dan extension; tanpa library JS di sisi client |
| Pencarian memakai `ILIKE` + index trigram (`pg_trgm`), bukan `tsvector` | Postgres tidak punya konfigurasi bahasa Indonesia; trigram juga menemukan potongan kata dan singkatan seperti "RCU" |
| Audio asli dihapus otomatis setelah 30 hari (`AUDIO_RETENTION_DAYS`) | Kuota Blob Hobby terbatas dan dipakai bersama; transkrip & rangkuman sudah cukup setelah meeting lewat |
| Email notifikasi lewat **Resend** (daftar langsung, paket gratis) | Resend via Vercel Marketplace mewajibkan domain sendiri; paket gratis Resend bisa mengirim dari `onboarding@resend.dev` ke email pemilik akun |
| Extension merekam **mono gabungan** (tab + mic), bukan stereo per kanal | Speechmatics batch tidak bisa diarization per-kanal sekaligus per-suara; voice library sudah mengenali pengguna |
| Format rekaman extension **MP4/AAC** (`MediaRecorder`), fallback WebM | MP4 dari Chrome punya durasi & bisa di-seek, ukuran kecil, dan diputar Safari iOS; WebM dari Chrome tidak menyimpan durasi |
| Aksi web memakai Server Actions, bukan REST API | Lebih sedikit kode; API route hanya untuk klien luar (Shortcut, extension) dan audio |

## 17. Diserahkan ke Implementer

- Versi pasti library (Next.js, Workflow SDK, Drizzle) — pilih versi stabil terbaru saat implementasi.
- Model OpenRouter default di `.env.example` — kuat di bahasa Indonesia, mendukung JSON schema, context window ≥ 128k token.
- Detail prompt rangkuman.
- Detail visual UI (komponen, warna, layout).
- Nilai threshold pencocokan suara (dikalibrasi Fase 4).
