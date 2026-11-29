// Cloudflare Worker: وسيط آمن بين التطبيق وGemini. المفتاح يبقى هنا فقط (env.GEMINI_API_KEY).
const PROMPT = 'هاي صورة أكلة. اكتب اسم الأكلة بالعربي بشكل قصير، وقدّر السعرات الحرارية الكلية لكل الموجود بالصورة. ردّ فقط بـ JSON بهالشكل: {"name":"...","calories":123}. إذا ما في أكل بالصورة خلي name فاضي وcalories صفر.';
const MODEL_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent";
const MAX_B64 = 1_500_000; // ~1.1MB؛ التطبيق يصغّر الصورة إلى 800px فهي أقل بكثير

function cors(env, req) {
  const allowed = (env.ALLOWED_ORIGIN || "").split(",").map(s => s.trim()).filter(Boolean);
  const o = req.headers.get("Origin") || "";
  const ok = allowed.length === 0 || allowed.includes(o);
  return {
    ok,
    headers: {
      "Access-Control-Allow-Origin": ok && o ? o : (allowed[0] || "*"),
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    },
  };
}
const json = (obj, status, h) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...h } });

export default {
  async fetch(req, env) {
    const { ok, headers } = cors(env, req);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const url = new URL(req.url);
    if (url.pathname !== "/analyze" || req.method !== "POST") return json({ error: "not_found" }, 404, headers);
    if (!ok) return json({ error: "forbidden_origin" }, 403, headers);
    if (!env.GEMINI_API_KEY) return json({ error: "server_not_configured" }, 500, headers);

    let body;
    try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400, headers); }
    const img = body && body.image;
    if (typeof img !== "string" || !/^[A-Za-z0-9+/=]+$/.test(img) || img.length > MAX_B64)
      return json({ error: "bad_image" }, 400, headers);

    const r = await fetch(MODEL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: "image/jpeg", data: img } }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      }),
    });
    if (!r.ok) return json({ error: "upstream_" + r.status }, 502, headers);
    try {
      const d = await r.json();
      const t = d.candidates[0].content.parts[0].text;
      const p = JSON.parse(t.replace(/```json|```/g, "").trim());
      return json({ name: String(p.name || ""), calories: Number(p.calories) || 0 }, 200, headers);
    } catch { return json({ error: "bad_upstream_response" }, 502, headers); }
  },
};
