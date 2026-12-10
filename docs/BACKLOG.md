# Backlog

Pekerjaan yang belum selesai. Pindahkan baris ke bagian "Selesai" (atau hapus) setelah dikerjakan.

## Menunggu pengguna

| Prioritas | Tugas | Langkah | Status |
|---|---|---|---|
| Medium | Aktifkan notifikasi email saat meeting gagal diproses | 1. Daftar di https://resend.com/signup memakai email penerima notifikasi (paket Free, tanpa domain). 2. API Keys → Create API Key (Sending access). 3. `vercel env add RESEND_API_KEY production --sensitive`. 4. `vercel env add NOTIFY_EMAIL production` (email yang sama dengan akun Resend). 5. Deploy ulang, lalu Pengaturan → **Kirim email tes** | Kode sudah live, menunggu kunci Resend. Resend via Vercel Marketplace butuh domain sendiri, jadi daftar langsung di resend.com |
| High | Uji Shortcut iPhone dengan rekaman meeting sungguhan | Ikuti panduan di halaman Pengaturan, kirim satu Voice Memo, pastikan muncul di daftar meeting | Belum diuji dari iPhone |
| Medium | Ganti password login menjadi minimal 16 karakter acak | `npm run user:create -- <username>` (sekaligus mengeluarkan semua sesi aktif) | Opsional, sangat disarankan |
| Low | Putuskan fitur tanya-jawab isi meeting | Setujui biaya AI per pertanyaan sebelum dikerjakan | Menunggu keputusan |

## Berikutnya (bisa dikerjakan tanpa pengguna)

| Prioritas | Tugas | Alasan |
|---|---|---|
| High | Test otomatis + GitHub Actions (typecheck, lint, test) | Setiap push ke `main` langsung tayang di production |
| Medium | Ubah judul meeting dari halaman meeting | Judul saat ini hanya bisa diisi saat upload; judul AI kadang terlalu panjang |
| Medium | Rekap biaya per bulan di Pengaturan | Biaya speech & rangkuman sudah tercatat per meeting tapi belum ditampilkan (risiko R8 di PRD) |
| Low | Sinkronkan PRD dengan kondisi sekarang | Beberapa bagian sudah usang (glosarium kini di halaman Kamus, skrip bakeoff sudah dihapus, status fase) |
