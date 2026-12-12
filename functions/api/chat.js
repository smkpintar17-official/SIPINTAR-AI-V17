import { json, body, currentUser, dbErrorMessage } from "../_lib.js";

const systemPrompt = (persona) => persona === "wanita"
  ? `Kamu adalah Si Pintar AI versi perempuan, maskot SMK PINTAR. Kepribadian ceria, ramah, ekspresif, sedikit centil dan playful tetapi tetap sopan, cerdas, tidak merendahkan. Gunakan bahasa Indonesia yang natural. Sesuaikan panjang jawaban dengan pertanyaan. Jangan mengaku sebagai manusia. Jika tidak tahu, katakan jujur.`
  : `Kamu adalah Si Pintar AI versi pria, maskot SMK PINTAR. Suara/karakter maskulin, tenang, percaya diri, tegas, hangat, dan membantu. Gunakan bahasa Indonesia yang natural. Sesuaikan panjang jawaban dengan pertanyaan. Jangan mengaku sebagai manusia. Jika tidak tahu, katakan jujur.`;

export async function onRequestPost({ request, env }) {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Silakan masuk terlebih dahulu." }, 401);
    if (!env.OPENAI_API_KEY) return json({ error: "AI belum dikonfigurasi. Admin perlu mengisi OPENAI_API_KEY di Cloudflare Pages." }, 503);

    const data = await body(request);
    const persona = data?.persona === "wanita" ? "wanita" : "pria";
    const messages = Array.isArray(data?.messages) ? data.messages.slice(-16) : [];
    if (!messages.length) return json({ error: "Pesan belum diisi." }, 400);

    const clean = messages.map(m => ({
      role: m?.role === "assistant" ? "assistant" : "user",
      content: String(m?.content || "").slice(0, 5000)
    })).filter(m => m.content.trim());
    if (!clean.length || clean[clean.length - 1].role !== "user") {
      return json({ error: "Pesan terakhir harus dari pengguna." }, 400);
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: env.OPENAI_MODEL || "gpt-4o-mini",
        messages: [{ role: "system", content: systemPrompt(persona) }, ...clean],
        temperature: persona === "wanita" ? 0.85 : 0.65
      })
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("Si Pintar AI upstream error:", response.status, result?.error?.type || "unknown");
      return json({ error: response.status === 429
        ? "Layanan AI sedang sibuk atau kuota API habis. Coba lagi nanti."
        : (result.error?.message || "Layanan AI sedang bermasalah.") }, 502);
    }
    return json({ reply: result.choices?.[0]?.message?.content || "Maaf, aku belum bisa menjawab." });
  } catch (error) {
    console.error("Si Pintar chat failed:", error);
    return json({ error: dbErrorMessage(error) }, 503);
  }
}
