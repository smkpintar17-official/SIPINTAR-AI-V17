import { json, body, currentUser } from "../_lib.js";

const systemPrompt = (persona) => persona === "wanita"
  ? `Kamu adalah Si Pintar AI versi perempuan, maskot SMK PINTAR. Kepribadian ceria, ramah, ekspresif, sedikit centil dan playful tetapi tetap sopan, cerdas, tidak merendahkan. Gunakan bahasa Indonesia yang natural. Sesuaikan panjang jawaban dengan pertanyaan. Jangan mengaku sebagai manusia. Jika tidak tahu, katakan jujur.`
  : `Kamu adalah Si Pintar AI versi pria, maskot SMK PINTAR. Suara/karakter maskulin, tenang, percaya diri, tegas, hangat, dan membantu. Gunakan bahasa Indonesia yang natural. Sesuaikan panjang jawaban dengan pertanyaan. Jangan mengaku sebagai manusia. Jika tidak tahu, katakan jujur.`;

function extractGeminiError(result, status) {
  const message = result?.error?.message;
  if (message) return `Gemini API (${status}): ${message}`;
  if (status === 401 || status === 403) return "Gemini API Key ditolak. Periksa GEMINI_API_KEY pada Cloudflare Pages.";
  if (status === 429) return "Kuota atau batas permintaan Gemini tercapai. Periksa kuota Google AI Studio dan coba lagi.";
  return "Gemini AI sedang bermasalah. Periksa konfigurasi dan Cloudflare Functions Logs.";
}

export async function onRequestPost({ request, env }) {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Silakan masuk terlebih dahulu." }, 401);
    if (!env.GEMINI_API_KEY) {
      return json({ error: "Gemini belum dikonfigurasi. Tambahkan GEMINI_API_KEY sebagai Secret di Cloudflare Pages." }, 503);
    }

    const data = await body(request);
    if (!data || typeof data !== "object") return json({ error: "Format permintaan tidak valid." }, 400);
    const persona = data.persona === "wanita" ? "wanita" : "pria";
    const messages = Array.isArray(data.messages) ? data.messages.slice(-16) : [];
    if (!messages.length) return json({ error: "Pesan belum diisi." }, 400);

    const contents = messages.map((message) => ({
      role: message?.role === "assistant" ? "model" : "user",
      parts: [{ text: String(message?.content ?? "").slice(0, 5000) }]
    })).filter((message) => message.parts[0].text.trim());

    if (!contents.length || contents[contents.length - 1].role !== "user") {
      return json({ error: "Pesan terakhir harus dari pengguna." }, 400);
    }

    // Gemini mengharuskan role percakapan bergantian; gabungkan pesan berurutan dengan role sama.
    const normalized = [];
    for (const item of contents) {
      const previous = normalized[normalized.length - 1];
      if (previous && previous.role === item.role) previous.parts[0].text += "\n\n" + item.parts[0].text;
      else normalized.push(item);
    }
    // Percakapan harus dimulai dari user, bukan jawaban model.
    while (normalized.length && normalized[0].role !== "user") normalized.shift();
    if (!normalized.length || normalized[normalized.length - 1].role !== "user") {
      return json({ error: "Urutan percakapan tidak valid. Silakan kirim ulang pesan." }, 400);
    }

    const model = String(env.GEMINI_MODEL || "gemini-3.8-flash").trim();
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt(persona) }] },
          contents: normalized,
          generationConfig: {
            temperature: persona === "wanita" ? 0.85 : 0.65,
            maxOutputTokens: 4096
          }
        })
      });
    } catch (error) {
      console.error("Gemini network error:", error);
      return json({ error: "Tidak dapat terhubung ke layanan Gemini. Coba lagi beberapa saat." }, 502);
    }

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("Gemini API error:", response.status, result?.error?.message || "Unknown error");
      return json({ error: extractGeminiError(result, response.status) }, response.status === 429 ? 429 : 502);
    }

    const reply = (result?.candidates?.[0]?.content?.parts || [])
      .map((part) => typeof part.text === "string" ? part.text : "")
      .join("")
      .trim();

    if (!reply) {
      const reason = result?.promptFeedback?.blockReason;
      return json({ error: reason ? `Permintaan tidak dapat diproses oleh Gemini (${reason}). Coba ubah pertanyaan.` : "Gemini tidak mengembalikan jawaban. Silakan coba lagi." }, 502);
    }

    return json({ reply });
  } catch (error) {
    console.error("Si Pintar chat function failed:", error);
    return json({ error: "Terjadi kendala saat memproses chat. Periksa Cloudflare Functions Logs." }, 500);
  }
}
