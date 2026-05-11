export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { topic, availableChords } = req.body;
  if (!topic) return res.status(400).json({ error: "Topic required" });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "API key not configured" });

  const prompt = `Kamu adalah instruktur gitar profesional. Buat tutorial gitar dalam Bahasa Indonesia untuk: "${topic}".

Chord yang tersedia: ${availableChords}

Balas HANYA dengan JSON valid. Tidak boleh ada teks lain selain JSON.

{
  "title": "judul tutorial",
  "level": "Pemula",
  "duration": "10-15 menit",
  "steps": [
    {
      "title": "judul step",
      "chord": "nama chord dari daftar atau null",
      "description": "penjelasan 2-3 kalimat",
      "tips": "tips singkat",
      "fingers": ["Jari 1: string ke-2 fret ke-1"]
    }
  ]
}`;

  // Coba beberapa model secara berurutan
  const models = [
    "gemini-2.0-flash",
    "gemini-1.5-flash",
    "gemini-1.5-flash-latest",
    "gemini-pro",
  ];

  let lastError = "";

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 1200,
          },
        }),
      });

      // Cek apakah response HTML (error page)
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("text/html")) {
        lastError = `Model ${model}: returned HTML (not available)`;
        continue;
      }

      const data = await response.json();

      if (!response.ok) {
        lastError = `Model ${model}: ${data.error?.message || JSON.stringify(data.error)}`;
        continue;
      }

      let text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      if (!text) {
        lastError = `Model ${model}: empty response`;
        continue;
      }

      // Bersihkan response
      text = text.trim();
      text = text.replace(/^```json\s*/i, "").replace(/\s*```$/i, "");
      text = text.replace(/^```\s*/i, "").replace(/\s*```$/i, "");
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) text = jsonMatch[0];

      const parsed = JSON.parse(text);
      // Tambahkan info model yang berhasil
      parsed._model = model;
      return res.status(200).json(parsed);

    } catch (err) {
      lastError = `Model ${model}: ${err.message}`;
      continue;
    }
  }

  // Semua model gagal
  return res.status(500).json({ error: "Semua model gagal. Error terakhir: " + lastError });
}
