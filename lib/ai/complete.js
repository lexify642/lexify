// Generic one-shot JSON completion across the configured provider (AI_PROVIDER + *_API_KEY).
// Returns null when no provider is configured, so callers can fall back to rule-based logic.
function configured() {
  const p = (process.env.AI_PROVIDER || "").toLowerCase();
  if (["openai", "anthropic", "gemini"].includes(p) && process.env[`${p.toUpperCase()}_API_KEY`]) return p;
  return null;
}

function parseJson(text) {
  const t = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const s = t.indexOf("{"), e = t.lastIndexOf("}");
  return JSON.parse(s >= 0 ? t.slice(s, e + 1) : t);
}

// Claude may think before it answers, so the reply can start with a "thinking"
// block. Only the text blocks are the answer.
function anthropicText(body) {
  if (body?.stop_reason === "refusal") throw new Error("Anthropic declined the request");
  if (body?.stop_reason === "max_tokens") throw new Error("Anthropic reply was cut off");
  return (body?.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
}
// Thinking counts towards max_tokens, so leave room for it on top of the answer.
const THINKING_ROOM = 6000;

async function completeJson(prompt, { maxTokens = 2500, timeoutMs = 50000 } = {}) {
  const p = configured();
  if (!p) return null;
  const signal = AbortSignal.timeout(timeoutMs);
  let text;
  if (p === "anthropic") {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal,
      headers: { "Content-Type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5", max_tokens: maxTokens + THINKING_ROOM, messages: [{ role: "user", content: prompt }] }),
    });
    if (!r.ok) throw new Error(`Anthropic ${r.status}`);
    text = anthropicText(await r.json());
  } else if (p === "openai") {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST", signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL || "gpt-4o-mini", messages: [{ role: "user", content: prompt }], response_format: { type: "json_object" }, temperature: 0 }),
    });
    if (!r.ok) throw new Error(`OpenAI ${r.status}`);
    text = (await r.json()).choices?.[0]?.message?.content;
  } else {
    const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0 } }),
    });
    if (!r.ok) throw new Error(`Gemini ${r.status}`);
    text = (await r.json()).candidates?.[0]?.content?.parts?.[0]?.text;
  }
  return parseJson(text);
}

module.exports = { completeJson, aiConfigured: configured, anthropicText, THINKING_ROOM };
