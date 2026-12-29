function extractCitationIndices(answerText) {
  const matches = [...String(answerText || "").matchAll(/\[(\d+)\]/g)];
  return matches.map((m) => Number(m[1]));
}

function verifyCitations(answerText, results) {
  const text = String(answerText || "").trim();
  if (!text || /^i do not know/i.test(text)) {
    return { valid: true, indices: [], reason: "refusal_or_empty" };
  }

  const indices = extractCitationIndices(text);
  if (indices.length === 0) {
    return { valid: false, indices: [], reason: "missing_citations" };
  }

  const outOfRange = indices.some((idx) => idx < 1 || idx > results.length);
  if (outOfRange) {
    return { valid: false, indices, reason: "out_of_range_citation" };
  }

  const answerTokens = new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 4)
  );

  for (const idx of new Set(indices)) {
    const chunkText = String(results[idx - 1]?.chunk?.text || "").toLowerCase();
    const hasOverlap = [...answerTokens].some((tok) => chunkText.includes(tok));
    if (!hasOverlap) {
      return { valid: false, indices, reason: `weak_support_for_${idx}` };
    }
  }

  return { valid: true, indices, reason: "ok" };
}

function computeConfidence(results, citationCheck, refused) {
  if (refused || !results.length) return 0;
  const topScore = results[0].rrfScore || 0;
  const normalized = Math.min(1, topScore / 0.033);
  const penalty = citationCheck.valid ? 1 : 0.4;
  return Number((normalized * penalty).toFixed(2));
}

module.exports = { extractCitationIndices, verifyCitations, computeConfidence };
