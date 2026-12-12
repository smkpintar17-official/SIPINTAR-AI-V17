import {
  json, body, randomId, randomToken, sha256, passwordHash,
  sessionCookie, validEmail, validPhone, dbErrorMessage
} from "../_lib.js";

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB) {
      return json({
        error: "D1_BINDING_MISSING",
        message: "Binding DB tidak ditemukan pada environment ini. Periksa Preview dan Production."
      }, 503);
    }

    // Reject oversized or malformed registration payloads before touching D1.
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return json({ error: "Format permintaan tidak valid. Muat ulang halaman lalu coba lagi." }, 415);
    }
    const data = await body(request);
    if (!data || typeof data !== "object") {
      return json({ error: "Data pendaftaran tidak terbaca. Muat ulang halaman dan coba lagi." }, 400);
    }

    const username = String(data.username || "").trim();
    const password = String(data.password || "");
    const email = String(data.email || "").trim().toLowerCase();
    const whatsapp = String(data.whatsapp || "").replace(/[()\s-]/g, "").trim();
    if (JSON.stringify(data).length > 12000) {
      return json({ error: "Data pendaftaran terlalu besar." }, 413);
    }

    if (username.length < 3 || username.length > 24 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
      return json({ error: "Username harus 3–24 karakter dan hanya boleh berisi huruf, angka, titik, garis, atau underscore." }, 400);
    }
    if (password.length < 8 || password.length > 128) {
      return json({ error: "Password minimal 8 karakter." }, 400);
    }
    if (!validEmail(email)) {
      return json({ error: "Format email belum benar. Contoh: nama@email.com." }, 400);
    }
    if (!validPhone(whatsapp)) {
      return json({ error: "Nomor WhatsApp tidak valid. Gunakan format 081234567890 atau +6281234567890." }, 400);
    }

    // Check table availability and duplicate fields before hashing.
    const duplicate = await env.DB.prepare(
      "SELECT username,email,whatsapp FROM users WHERE username=? COLLATE NOCASE OR email=? COLLATE NOCASE OR whatsapp=?"
    ).bind(username, email, whatsapp).first();

    if (duplicate) {
      const field = duplicate.username?.toLowerCase() === username.toLowerCase() ? "Username" :
        duplicate.email?.toLowerCase() === email ? "Email" : "Nomor WhatsApp";
      return json({ error: `${field} sudah terdaftar. Silakan masuk atau gunakan data lain.` }, 409);
    }

    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const salt = [...saltBytes].map(b => b.toString(16).padStart(2, "0")).join("");
    const hash = await passwordHash(password, salt);
    const id = randomId();
    const token = randomToken();
    const tokenHash = await sha256(token);
    const expiresAt = Math.floor(Date.now() / 1000) + 1209600;

    // D1 batch runs both inserts atomically. No half-created account if session insert fails.
    await env.DB.batch([
      // Remove expired sessions opportunistically to keep the table compact.
      env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(Math.floor(Date.now() / 1000)),
      env.DB.prepare(
        "INSERT INTO users (id,username,password_hash,password_salt,email,whatsapp) VALUES (?,?,?,?,?,?)"
      ).bind(id, username, hash, salt, email, whatsapp),
      env.DB.prepare(
        "INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)"
      ).bind(tokenHash, id, expiresAt)
    ]);

    return json(
      { ok: true, user: { id, username, email } },
      201,
      { "set-cookie": sessionCookie(token) }
    );
  } catch (error) {
    console.error("Si Pintar registration failed:", error);
    return json({ error: dbErrorMessage(error) }, 500);
  }
}
