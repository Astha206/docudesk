async function askModel(prompt){
    const model = process.env.GEMINI_MODEL
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const apiKey = process.env.GEMINI_API_KEY;
    const start = Date.now();

    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
            contents: [
                {
                    role: "user",
                    parts: [{ text: prompt }],
                },
            ],
        }),
    });


    const latencyMs = Date.now() - start;
    if(!response.ok){
        const errorText = await response.text();
        throw new Error(
            `Gemini request failed (${response.status}) after ${latencyMs}ms: ${errorText}`
        )
    }

    const data = await response.json();
  const reply =
    data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";

  console.log({
    latencyMs,
    usageMetadata: data.usageMetadata ?? null,
  });

  return reply;
}



module.exports = { askModel };



