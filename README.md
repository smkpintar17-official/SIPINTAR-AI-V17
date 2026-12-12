# SI PINTAR AI V4 — Cloudflare Pages + D1

Aplikasi web berbahasa Indonesia untuk berbicara dengan dua maskot:
- **Kak Si Pintar V.1** (maskot pria)
- **Si Pintari V.2** (maskot perempuan)

Tema merah-putih, responsif untuk HP/desktop, percakapan AI, text-to-speech, speech-to-text (browser yang mendukung), registrasi, login, sesi cookie HttpOnly, dan dashboard admin.

## Struktur repository GitHub

Pastikan folder berikut berada langsung di root repository (jangan dibungkus folder lain):

```text
/
├── public/
│   ├── index.html
│   ├── app.js
│   ├── style.css
│   ├── _redirects
│   ├── _headers
│   └── assets/
├── functions/
│   ├── _lib.js
│   └── api/
│       ├── admin/users.js
│       ├── chat.js
│       ├── health.js
│       ├── login.js
│       ├── logout.js
│       ├── me.js
│       └── register.js
├── schema.sql
└── README.md
```

## A. Upload source ke GitHub

1. Buka https://github.com/new lalu buat repository, misalnya `si-pintar-ai-v4`.
2. Pilih **Public** atau **Private** sesuai kebutuhan, lalu buat repository.
3. Ekstrak ZIP project ini di komputer.
4. Buka repository GitHub > **Add file** > **Upload files**.
5. Upload ISI folder project: `public`, `functions`, `schema.sql`, dan `README.md` (bukan file ZIP dan bukan folder pembungkus).
6. Klik **Commit changes** ke branch `main`.

## B. Hubungkan GitHub ke Cloudflare Pages

1. Login ke https://dash.cloudflare.com/.
2. Buka **Workers & Pages** > **Create application** > **Pages** > **Connect to Git**.
3. Pilih GitHub dan repository `si-pintar-ai-v4`.
4. Atur Build settings:
   - Framework preset: **None**
   - Production branch: **main**
   - Root directory: `/` (kosong/default)
   - Build command: **kosong** (tidak perlu build)
   - Build output directory: `public`
5. Klik **Save and Deploy**.

**Penting:** folder `functions` wajib berada di root repository sejajar dengan `public`. Jangan meletakkan `functions` di dalam `public`. Integrasi Git Cloudflare Pages diperlukan agar Pages Functions ikut diproses.

## C. Buat database D1

1. Cloudflare Dashboard > **Workers & Pages** > **D1 SQL Database**.
2. Klik **Create database**, beri nama `si-pintar-db`.
3. Buka database tersebut > **Console**.
4. Salin seluruh isi file `schema.sql`, tempel, lalu jalankan.
5. Kembali ke **Workers & Pages** > pilih project Pages `si-pintar-ai-v4`.
6. Buka **Settings** > **Bindings** > **Add** > **D1 database**.
7. Isi variable name persis `DB`, lalu pilih database `si-pintar-db`.
8. Simpan. Pastikan binding tersedia pada environment Production. Jika memakai Preview deployment, pasang binding juga pada Preview.
9. Buat deployment baru (retry deployment terbaru) setelah menyimpan binding.

Jalankan SQL pada database yang sama persis dengan database yang dipilih pada binding `DB`.

## D. Tambahkan secrets untuk AI dan admin

Di project Pages > **Settings** > **Variables and Secrets** tambahkan pada Production:

| Nama | Jenis | Nilai |
|---|---|---|
| `OPENAI_API_KEY` | Secret | API key OpenAI milik pengelola |
| `OPENAI_MODEL` | Text | `gpt-4o-mini` atau model API yang tersedia di akun |
| `ADMIN_KEY` | Secret | Buat kata kunci acak yang panjang dan rahasia |

Jangan menaruh API key di `public/app.js`, HTML, GitHub, atau file yang dapat diakses pengunjung. Masukkan hanya melalui Secrets Cloudflare. Setelah menambah/mengubah secret, deploy ulang.

## E. Tes sebelum digunakan

Ganti `https://NAMA-PROJECT.pages.dev` dengan domain Pages milikmu.

1. Buka `https://NAMA-PROJECT.pages.dev/api/health`.
2. Hasil yang benar adalah JSON dengan `"ok":true`, `"database_binding":true`, `"users_table":true`, dan `"sessions_table":true`.
3. Buka halaman utama > pilih maskot > klik masuk > pilih **Daftar Akun**.
4. Daftar dengan username 3–24 karakter, password minimal 8 karakter, email valid, dan nomor WhatsApp.
5. Jika berhasil, aplikasi langsung masuk ke ruang chat.
6. Logout, lalu tes login dengan akun yang baru dibuat.
7. Kirim pesan ke maskot. Fitur chat memerlukan `OPENAI_API_KEY` yang valid.

## F. Arti error yang sering muncul

- `D1_BINDING_MISSING`: binding D1 belum dibuat atau nama binding bukan `DB`.
- `SCHEMA_INCOMPLETE` / tabel belum dibuat: jalankan `schema.sql` pada database yang benar, lalu deploy ulang.
- `Username/Email/Nomor WhatsApp sudah terdaftar`: data tersebut sudah dipakai akun lain.
- `OPENAI_API_KEY`: secret belum ditambahkan atau tidak valid.
- Endpoint tidak mengirim JSON / 404: pastikan folder `functions` berada di root repository, deploy melalui Git integration, dan periksa Functions logs.

## Catatan penting

- Password tidak disimpan sebagai teks biasa. Password di-hash menggunakan PBKDF2-SHA256 dengan salt acak.
- Token sesi disimpan sebagai hash di D1 dan dikirim ke browser melalui cookie `HttpOnly`, `Secure`, `SameSite=Lax`.
- Email/nomor WhatsApp divalidasi formatnya, tetapi belum diverifikasi OTP.
- Suara memakai fitur bawaan browser. Dukungan suara Indonesia bergantung pada perangkat/browser.
- Penggunaan AI melalui API dapat menimbulkan biaya sesuai pemakaian dan tarif penyedia API.
- Jangan bagikan `ADMIN_KEY` atau `OPENAI_API_KEY`.
