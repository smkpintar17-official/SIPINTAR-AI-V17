import { json } from "../../_lib.js";

export async function onRequestGet({ request, env }) {
  const expected = env.ADMIN_KEY;
  const supplied = request.headers.get("x-admin-key") || "";

  if (!expected) {
    return json({ error: "ADMIN_KEY belum dikonfigurasi di Cloudflare Pages." }, 503);
  }
  if (!supplied || supplied !== expected) {
    return json({ error: "Admin Key tidak valid." }, 401);
  }
  if (!env.DB) {
    return json({ error: "Database D1 belum terhubung. Tambahkan binding dengan nama DB." }, 503);
  }

  try {
    const result = await env.DB.prepare(
      "SELECT username, email, whatsapp, created_at FROM users ORDER BY created_at DESC LIMIT 500"
    ).all();
    const users = result.results || [];
    return json({ total: users.length, users });
  } catch (error) {
    return json({ error: "Gagal membaca database. Pastikan tabel users sudah dibuat." }, 500);
  }
}
