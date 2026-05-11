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

PENTING: Balas HANYA dengan JSON valid saja. Jangan tambahkan teks apapun sebelum atau sesudah JSON. Jangan gunakan backtick atau markdown.

Format JSON yang harus dikembalikan:
{
  "title": "judul tutorial menarik",
  "level": "Pemula",
  "duration": "10-15 menit",
  "steps": [
    {
      "title": "judul step singkat",
      "chord": "nama chord dari daftar atau null",
      "description": "penjelasan 2-3 kalimat dalam Bahasa Indonesia",
      "tips": "tips singkat praktis",
      "fingers": ["Jari 1: string ke-2 fret ke-1"]
    }
  ]
}

Buat 4-5 steps. Gunakan chord PERSIS dari daftar yang tersedia.`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.5,
          maxOutputTokens: 1200,
          responseMimeType: "application/json",
        },
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      const errMsg = data.error?.message || JSON.stringify(data);
      return res.status(response.status).json({ error: errMsg });
    }

    let text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";

    // Bersihkan semua kemungkinan wrapper
    text = text.trim();
    text = text.replace(/^```json\s*/i, "").replace(/\s*```$/, "");
    text = text.replace(/^```\s*/i, "").replace(/\s*```$/, "");

    // Ambil JSON dari dalam teks jika ada teks lain
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) text = jsonMatch[0];

    const parsed = JSON.parse(text);
    return res.status(200).json(parsed);

  } catch (err) {
    return res.status(500).json({ error: "Parse error: " + err.message });
  }
}
