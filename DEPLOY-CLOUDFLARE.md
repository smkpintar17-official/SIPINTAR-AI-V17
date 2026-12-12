# SI PINTAR AI V8.0 — Gemini + Cloudflare Pages

Aplikasi web ringan dengan login/registrasi, database Cloudflare D1, riwayat percakapan, dua pilihan karakter, delapan template aktivitas, dan integrasi Google Gemini API.

## Fitur V8.0
- Login dan registrasi akun. Password di-hash menggunakan PBKDF2; sesi disimpan sebagai hash token di D1.
- Riwayat percakapan tersimpan per akun di Cloudflare D1.
- Karakter Kak Si Pintar V.1 dan Si Pintari V.2.
- CURHAT: “APA YANG INGIN KAMU TANYAKAN?”
- ILMU: Alam, Sosial, Formal.
- BERMAIN: Games (tebak angka) dan Tonton YouTube (pencarian YouTube).
- Identitas: Si Pintar adalah MASKOT SMK PITULAS MUNCAR.
- Pembuat: Hoelwiel Febtha B.L,S.Kom.
- Gemini API hanya dipanggil dari Cloudflare Worker; API key tidak dikirim ke browser.

## 1. Persiapan
- Akun Cloudflare.
- Node.js LTS.
- Akun Google AI Studio dengan Gemini API key: https://aistudio.google.com/apikey

## 2. Buat database D1
Jalankan dari folder project (folder yang berisi `schema.sql`):

```bash
npm install -g wrangler
wrangler login
wrangler d1 create si-pintar-db
wrangler d1 execute si-pintar-db --remote --file=./schema.sql
```

Simpan database ID yang diberikan Cloudflare jika ingin mengikat database melalui konfigurasi.

## 3. Deploy ke Cloudflare Pages
Buat project Pages lalu deploy folder `public` sebagai output. Dengan Wrangler:

```bash
wrangler pages project create si-pintar-ai-v8
wrangler pages deploy public --project-name si-pintar-ai-v8
```

Atau hubungkan repository GitHub di Workers & Pages → Create → Pages → Connect to Git. Gunakan:
- Framework preset: None
- Build command: kosongkan
- Build output directory: `public`

File `public/_worker.js` adalah Pages Functions advanced-mode worker untuk API dan melayani aset melalui binding `ASSETS`.

## 4. Hubungkan D1 ke Pages
Cloudflare Dashboard → Workers & Pages → project `si-pintar-ai-v8` → Settings → Bindings → Add → D1 database.
- Variable name: `DB`
- Database: `si-pintar-db`

Pastikan database yang diikat adalah database yang sama tempat `schema.sql` dijalankan. Setelah menambah binding, deploy ulang.

## 5. Pasang Gemini API key (WAJIB)
Buat API key di https://aistudio.google.com/apikey. Di Cloudflare Pages → Settings → Variables and Secrets → Add:

| Type | Name | Value |
|---|---|---|
| Secret | `GEMINI_API_KEY` | API key dari Google AI Studio |
| Variable (opsional) | `GEMINI_MODEL` | `gemini-2.5-flash` |

Model default pada kode adalah `gemini-2.5-flash`. Bila model tersebut tidak tersedia pada akun/region, pilih model Gemini yang tersedia dan ubah variable `GEMINI_MODEL`. Simpan lalu deploy ulang.

**Jangan** menaruh API key di `index.html`, `app.js`, file konfigurasi publik, atau repository GitHub. Hapus Secret Qwen lama jika sudah tidak digunakan.

## 6. Tes aplikasi
1. Buka URL `https://NAMA-PROJECT.pages.dev`.
2. Buat akun melalui menu Daftar.
3. Login.
4. Pilih karakter dan template.
5. Kirim pesan percobaan seperti “Jelaskan fotosintesis” atau “Aku ingin curhat”.
6. Periksa `https://NAMA-PROJECT.pages.dev/api/health`; status `READY` menandakan binding dan tabel D1 siap. Endpoint health hanya menguji database, bukan validitas Gemini key.

## Troubleshooting
- `GEMINI_API_KEY_MISSING`: Secret bernama persis `GEMINI_API_KEY` belum dipasang pada environment Pages yang aktif.
- Error 401/403 dari Gemini: API key salah, tidak aktif, atau tidak memiliki izin.
- Error 429: kuota/rate limit Gemini tercapai; periksa penggunaan dan billing/kuota Google AI Studio.
- Error model: pastikan nilai `GEMINI_MODEL` sesuai model yang tersedia pada akun.
- `SCHEMA_INCOMPLETE`: jalankan `schema.sql` pada D1 yang sama dengan binding `DB`.

## Struktur
```text
SI-PINTAR-AI-V8/
├── public/
│   ├── _worker.js
│   ├── index.html
│   ├── app.js
│   ├── style.css
│   └── assets/
├── schema.sql
└── wrangler.toml
```

Catatan: aplikasi ini memakai Gemini API melalui Google AI Studio API, bukan mengakses aplikasi web Gemini. Pemakaian mengikuti kuota, model, wilayah, dan ketentuan akun Google.
