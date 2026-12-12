import { json, body, passwordHash, randomToken, sha256, sessionCookie, dbErrorMessage } from "../_lib.js";

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB) return json({ error: "Database D1 belum terhubung. Tambahkan binding bernama DB di Cloudflare Pages." }, 503);
    const data = await body(request);
    const username = String(data?.username || "").trim();
    const password = String(data?.password || "");
    if (!username || !password) return json({ error: "Username dan password wajib diisi." }, 400);

    const user = await env.DB.prepare(
      "SELECT id,username,email,password_hash,password_salt FROM users WHERE username=? COLLATE NOCASE"
    ).bind(username).first();
    if (!user) return json({ error: "Username atau password salah." }, 401);

    const candidate = await passwordHash(password, user.password_salt);
    if (candidate !== user.password_hash) return json({ error: "Username atau password salah." }, 401);

    const token = randomToken();
    await env.DB.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)")
      .bind(await sha256(token), user.id, Math.floor(Date.now()/1000) + 1209600).run();
    return json({ ok: true, user: { id: user.id, username: user.username, email: user.email } }, 200, { "set-cookie": sessionCookie(token) });
  } catch (error) {
    return json({ error: dbErrorMessage(error) }, 500);
  }
}
