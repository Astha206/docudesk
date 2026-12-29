const fs = require("fs");

async function runQaEval(datasetPath, endpoint = "http://localhost:3000/api/ask") {
  const cases = JSON.parse(fs.readFileSync(datasetPath, "utf8"));
  const results = [];

  for (const item of cases) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: item.question }),
    });
    const data = await res.json();
    results.push({
      id: item.id,
      expectedRefusal: Boolean(item.unanswerable),
      refused: Boolean(data.refused),
      citationCount: (data.citations || []).length,
      latencyMs: data.latencyMs,
    });
  }

  console.log(JSON.stringify(results, null, 2));
}

if (require.main === module) {
  runQaEval(process.argv[2] || "eval/qa_cases.json").catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
