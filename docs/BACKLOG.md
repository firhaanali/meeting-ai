# Backlog

Pekerjaan yang belum selesai. Hapus baris setelah dikerjakan.

## Menunggu pengguna

| Prioritas | Tugas | Langkah | Status |
|---|---|---|---|
| High | Cek kebijakan tempat kerja sebelum memproses meeting kerja | Pastikan merekam meeting dan memproses isinya di layanan cloud (Speechmatics, OpenRouter, Vercel, Neon) diizinkan. Jika tidak, hapus meeting kerja yang sudah ada dan pakai app ini hanya untuk meeting non-kerja | Belum dicek |
| High | Uji Chrome extension di Google Meet / Zoom / Teams web sungguhan (laptop pribadi) | Ikuti panduan "Memasang Chrome Extension" di halaman Pengaturan, rekam satu meeting pendek | Sudah diuji otomatis di Chromium, belum di meeting sungguhan |
| High | Uji Shortcut iPhone dengan rekaman meeting sungguhan | Ikuti panduan di halaman Pengaturan, kirim satu Voice Memo, pastikan muncul di daftar meeting | Belum diuji dari iPhone |
| Medium | Aktifkan notifikasi email saat meeting gagal diproses | 1. Daftar di https://resend.com/signup memakai email penerima notifikasi (paket Free, tanpa domain). 2. API Keys → Create API Key (Sending access). 3. `vercel env add RESEND_API_KEY production --sensitive`. 4. `vercel env add NOTIFY_EMAIL production` (email yang sama dengan akun Resend). 5. Deploy ulang, lalu Pengaturan → **Kirim email tes** | Kode sudah live, menunggu kunci Resend. Resend via Vercel Marketplace butuh domain sendiri, jadi daftar langsung di resend.com |
| Medium | Ganti password login menjadi minimal 16 karakter acak | `npm run user:create -- <username>` (sekaligus mengeluarkan semua sesi aktif) | Opsional, sangat disarankan |
| Low | Tampilkan sisa kredit Speechmatics di Pengaturan | `vercel env add SPEECH_CREDIT_USD production` isi `100`, lalu deploy ulang | Kode sudah live; tanpa env ini hanya rekap biaya bulanan yang tampil |
| Low | Hapus env lama `SPEECH_VOCABULARY` di Vercel | `vercel env rm SPEECH_VOCABULARY production` | Tidak dipakai lagi sejak kamus pindah ke halaman Kamus |
| Low | Putuskan fitur tanya-jawab isi meeting | Setujui biaya AI per pertanyaan sebelum dikerjakan | Menunggu keputusan |

## Berikutnya

| Prioritas | Tugas | Catatan |
|---|---|---|
| Medium | Mode lokal untuk meeting sensitif: transkripsi di Mac dengan whisper.cpp atau MLX Whisper, tanpa mengirim audio ke cloud | Perlu keputusan desain dulu: hasil tetap disimpan di Neon dan dirangkum lewat OpenRouter, atau semuanya lokal. Referensi: Meetily, Hyprnote. Bandingkan akurasi bahasa Indonesia dengan Speechmatics pada rekaman non-kerja |
