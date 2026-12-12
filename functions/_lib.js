const encoder = new TextEncoder();

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}
export async function body(request) {
  try { return await request.json(); } catch { return null; }
}
export function randomId() { return crypto.randomUUID(); }
export function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
}
export async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}
export async function passwordHash(password, saltHex) {
  const salt = Uint8Array.from(saltHex.match(/.{2}/g).map(x => parseInt(x, 16)));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 210000, hash: "SHA-256" }, key, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, "0")).join("");
}
export function cookieValue(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const item = raw.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  if (!item) return null;
  try { return decodeURIComponent(item.slice(name.length + 1)); }
  catch { return null; }
}
export async function currentUser(request, env) {
  if (!env.DB) throw new Error("Database D1 belum terhubung. Buka Cloudflare Pages > Settings > Bindings, lalu tambahkan D1 dengan Variable name DB.");
  const token = cookieValue(request, "sp_session");
  if (!token) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.email FROM sessions s JOIN users u ON u.id=s.user_id
     WHERE s.token_hash=? AND s.expires_at>?`
  ).bind(tokenHash, Math.floor(Date.now() / 1000)).first();
  return row || null;
}
export function sessionCookie(token, maxAge = 60 * 60 * 24 * 14) {
  return `sp_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
export function clearCookie() { return "sp_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"; }
export function validEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email); }
export function validPhone(phone) { return /^\+?[0-9][0-9\s-]{8,17}$/.test(phone); }
export function dbErrorMessage(error) {
  const msg = String(error?.message || "");
  if (/no such table/i.test(msg)) return "Tabel database belum dibuat. Buka D1 > Console, lalu jalankan seluruh isi file schema.sql.";
  if (/no such column/i.test(msg)) return "Struktur tabel database belum sesuai versi 2.0. Periksa schema.sql dan lakukan migrasi database.";
  if (/unique constraint/i.test(msg)) return "Username, email, atau nomor WhatsApp sudah pernah digunakan.";
  if (/database|D1|binding/i.test(msg)) return "Database belum siap. Pastikan D1 sudah terhubung dengan binding bernama DB.";
  return "Terjadi kendala pada server. Coba lagi beberapa saat. Jika berulang, periksa Cloudflare Functions Logs.";
}
