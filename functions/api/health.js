import { json } from "../_lib.js";

export async function onRequestGet({ env }) {
  const checks = {
    function: "OK",
    database_binding: Boolean(env.DB),
    users_table: false,
    sessions_table: false,
    gemini_api_key: Boolean(env.GEMINI_API_KEY)
  };

  if (!env.DB) {
    return json({
      ok: false,
      status: "DB_BINDING_MISSING",
      message: "Cloudflare Function berjalan, tetapi binding D1 bernama DB tidak ditemukan pada environment ini.",
      checks
    }, 503);
  }

  try {
    const result = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','sessions')"
    ).all();
    const names = new Set((result.results || []).map(row => row.name));
    checks.users_table = names.has("users");
    checks.sessions_table = names.has("sessions");

    if (!checks.users_table || !checks.sessions_table) {
      return json({
        ok: false,
        status: "SCHEMA_INCOMPLETE",
        message: "Binding D1 aktif, tetapi tabel users atau sessions belum ditemukan. Jalankan schema.sql pada database yang sama.",
        checks
      }, 503);
    }

    return json({
      ok: true,
      status: "READY",
      message: "Cloudflare Pages Functions dan database D1 terhubung.",
      services: { gemini_configured: checks.gemini_api_key },
      checks
    });
  } catch (error) {
    console.error("Si Pintar health check failed:", error);
    return json({
      ok: false,
      status: "D1_QUERY_FAILED",
      message: "Binding ditemukan, tetapi query D1 gagal. Periksa database yang dipilih dan Cloudflare Functions Logs.",
      detail: String(error?.message || error),
      checks
    }, 500);
  }
}
