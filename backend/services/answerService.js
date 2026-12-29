const GENERATION_MODEL =
  process.env.GEMINI_CHAT_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash";
const MIN_TOP_RRF_SCORE = 0.012;

function formatContext(results) {
  return results
    .map((entry, i) => {
      const c = entry.chunk;
      return `[${i + 1}] (doc: ${c.documentId}, section: ${c.section}, chunk: ${c.chunkIndex})\n${c.text}`;
    })
    .join("\n\n");
}

async function generateGroundedAnswer(question, results, { strictRetryNote = "" } = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY");

  const contextBlock = formatContext(results);
  const systemInstruction = [
    "You are DocuDesk's grounded invoice assistant.",
    "Answer ONLY using the numbered context chunks below.",
    "Cite every factual claim with [1], [2], etc. matching the chunk numbers.",
    'If the context does not contain enough evidence to answer, reply strictly with: "I do not know".',
    strictRetryNote,
  ]
    .filter(Boolean)
    .join(" ");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GENERATION_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: [
        {
          role: "user",
          parts: [{ text: `Context:\n${contextBlock}\n\nQuestion: ${question}` }],
        },
      ],
      generationConfig: { temperature: 0.1 },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini generation failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "I do not know";
}

module.exports = { generateGroundedAnswer, MIN_TOP_RRF_SCORE };
