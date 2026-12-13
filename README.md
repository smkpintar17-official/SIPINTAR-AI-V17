# SI PINTAR AI V2.0 — Cloudflare Pages

Aplikasi web Si Pintar AI V2.0 dengan:
- Halaman video YouTube sebelum login.
- Pilihan karakter Kak Si Pintar (pria) atau Si Pintari (wanita) sebelum login/daftar.
- Registrasi username, password, WhatsApp, email.
- Login dan sesi aman melalui cookie HttpOnly.
- Chat AI melalui Cloudflare Pages Functions.
- Database Cloudflare D1.
- Dashboard pemeriksaan data pendaftar.
- Antarmuka responsif desktop dan ponsel.
- Kredit: Design by Hoelwiel Febtha B.L,S.Kom.

## Struktur repository
Upload isi folder project ke ROOT GitHub repository:
- `public/`
- `functions/`
- `schema.sql`

Paket ini sengaja TIDAK menyertakan `wrangler.toml`, agar Cloudflare tidak lagi membaca placeholder database UUID. Hubungkan D1 lewat Dashboard Pages Bindings.

## Pengaturan Cloudflare Pages
- Framework preset: None
- Root directory: kosong
- Build command: kosong
- Build output directory: `public`
- Production branch: `main`

PENTING: Gunakan Git integration agar folder `/functions` dibangun sebagai Pages Functions.

## Database D1
1. Cloudflare Dashboard > Workers & Pages > D1 SQL Database.
2. Buat database (atau pilih database yang sudah ada).
3. Buka Console, jalankan isi `schema.sql`.
4. Pages project > Settings > Bindings > Add > D1 database.
5. Variable name harus persis `DB`, lalu pilih database D1 tersebut.
6. Simpan dan deploy ulang.

Jika registrasi masih menampilkan pesan tabel belum dibuat, jalankan `schema.sql` pada database yang sama persis dengan database yang dipilih pada binding `DB`.

## Secrets / Variables
Di Pages project > Settings > Variables and Secrets, buat untuk Production:
- `GEMINI_API_KEY` (Secret): API key Google Gemini dari Google AI Studio (Secret).
- `GEMINI_MODEL` (Text, opsional): nama model Gemini, default aplikasi adalah `gemini-3.8-flash`.
- `ADMIN_KEY` (Secret): kunci rahasia untuk halaman `/admin`.

Dapatkan API key melalui Google AI Studio. Isi nilai `GEMINI_API_KEY` dengan API key milik Anda; jangan menaruh key di `public/app.js`, HTML, repository GitHub, atau membagikannya di screenshot. `GEMINI_MODEL` boleh tidak dibuat karena aplikasi otomatis memakai `gemini-3.8-flash`.

Setelah mengubah binding atau variables, lakukan redeploy agar Functions memakai konfigurasi terbaru.

## Penyebab umum pendaftaran gagal
- Binding D1 tidak ada atau nama binding bukan `DB`.
- Tabel `users` / `sessions` belum dibuat pada database D1 yang terhubung.
- Database yang dijalankan `schema.sql` berbeda dari database binding.
- Username, email, atau nomor WhatsApp sudah terdaftar.
Versi 2.0 menampilkan pesan kesalahan yang lebih spesifik agar penyebabnya bisa diketahui, bukan hanya "Terjadi kesalahan".

## Diagnostik koneksi (V2.1)
Buka `/api/health` pada domain Preview maupun Production. Endpoint ini menguji apakah Pages Functions berjalan, binding `DB` tersedia, dan tabel `users` serta `sessions` terbaca. Halaman login juga menyediakan tombol **Periksa koneksi server**.

Pastikan binding D1 bernama persis `DB` dipasang pada environment Preview DAN Production. Setelah mengubah binding, buat deployment baru pada branch/environment yang sedang diuji.

## Uji aplikasi
1. Buka domain Pages.
2. Pilih karakter di halaman pembuka.
3. Klik Masuk ke Si Pintar AI.
4. Pilih Daftar Akun dan isi semua kolom.
5. Jika berhasil, pengguna otomatis masuk ke ruang chat.
6. Pilih karakter lain melalui panel kiri kapan saja.
7. Admin: buka `/admin`, masukkan `ADMIN_KEY`.

## Catatan
- Pemilihan karakter disimpan di browser pengguna.
- Suara memakai Speech Synthesis browser; kualitas suara berbeda menurut perangkat.
- Email dan WhatsApp diperiksa formatnya, belum diverifikasi melalui OTP.
- Chat memerlukan Gemini API Key dan kuota/biaya penggunaan sesuai ketentuan Google AI Studio.
