# Si Pintar AI V2.1 — Panduan Deploy Cloudflare Pages

## 1. Isi repository
Unggah ISI folder ZIP ke root repository GitHub (bukan folder pembungkus):
- `public/`
- `functions/`
- `schema.sql`
- `README.md`

Jangan menambahkan `wrangler.toml` dengan UUID placeholder. Untuk paket ini, D1 dihubungkan melalui Dashboard Pages.

## 2. Build settings
- Framework preset: None
- Root directory: `/` atau kosong
- Build command: kosong
- Build output directory: `public`
- Production branch: branch utama yang benar (misalnya `main`)

Pastikan setelah upload, GitHub menampilkan `public` dan `functions` sejajar di root repository.

## 3. D1 bindings
Pada project Pages yang sama dengan domain aplikasi:
- Settings → Bindings → Add → D1 database
- Variable name: `DB` (huruf kapital)
- D1 database: `si-pintar-ai-db`

Periksa dan pasang binding pada Preview dan Production jika keduanya digunakan. Lakukan deployment baru setelah mengubah binding.

## 4. Tes route sebelum daftar
Buka:
- `https://DOMAIN-PREVIEW/api/health`
- `https://DOMAIN-PRODUCTION/api/health`

Hasil yang diharapkan:
`{"ok":true,"status":"READY",...}`

Arti hasil lain:
- `DB_BINDING_MISSING`: Functions berjalan, tetapi binding `DB` tidak ada pada environment itu.
- `SCHEMA_INCOMPLETE`: binding ada, tetapi tabel `users` atau `sessions` tidak ditemukan.
- `D1_QUERY_FAILED`: binding ditemukan tetapi query D1 gagal.
- Halaman 404 atau HTML: Pages Function tidak ikut ter-deploy atau file route tidak berada pada folder `/functions/api/`.

## 5. Database
Database yang sudah berisi tabel `users` dan `sessions` tidak perlu dibuat ulang. `schema.sql` aman dijalankan ulang karena menggunakan `CREATE TABLE IF NOT EXISTS`.

## 6. AI chat
Agar percakapan AI aktif, buat Secret `GEMINI_API_KEY` dari Google AI Studio pada environment yang diperlukan. Variable `GEMINI_MODEL` bersifat opsional; default aplikasi adalah `gemini-3.8-flash`. Jangan menaruh API key di file frontend atau repository GitHub. Setelah menyimpan pengaturan, lakukan redeploy. Pendaftaran dan login tidak bergantung pada API key AI.

Setelah deploy, buka `/api/health`. Pada hasil `checks`, nilai `gemini_api_key` harus `true` agar chat dapat digunakan.

## 7. Catatan penting
Jangan mengirim password, API key, Admin Key, atau token sesi melalui screenshot. Jika registrasi gagal, tes `/api/health` terlebih dahulu lalu periksa Pages → Deployments → Functions logs.
