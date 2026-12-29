const express = require("express");
const AskLog = require("../models/askLog");
const { detectPromptInjection } = require("../middleware/safetyMiddleware");
const { hybridSearch } = require("../services/hybridSearchService");
const { generateGroundedAnswer, MIN_TOP_RRF_SCORE } = require("../services/answerService");
const { verifyCitations, computeConfidence } = require("../services/citationService");

const router = express.Router();

router.post("/ask", async (req, res) => {
  const start = Date.now();
  const question = String(req.body?.question || "").trim();
  if (!question) {
    return res.status(400).json({ error: "question is required" });
  }

  try {
    if (detectPromptInjection(question)) {
      console.warn("[safety] Prompt injection detected in /api/ask:", question.slice(0, 120));
      const latencyMs = Date.now() - start;
      await AskLog.create({
        question,
        refused: true,
        confidence: 0,
        latencyMs,
        chunkIds: [],
        citationValid: true,
      });
      return res.json({
        answer: "I do not know",
        refused: true,
        confidence: 0,
        latencyMs,
        citations: [],
        flagged: true,
      });
    }

    const results = await hybridSearch(question, { topK: 6 });
    const topScore = results[0]?.rrfScore ?? 0;

    let answer = "I do not know";
    let refused = true;
    let check = { valid: true, indices: [], reason: "weak_retrieval" };

    if (results.length > 0 && topScore >= MIN_TOP_RRF_SCORE) {
      answer = await generateGroundedAnswer(question, results);
      check = verifyCitations(answer, results);

      if (!check.valid) {
        answer = await generateGroundedAnswer(question, results, {
          strictRetryNote:
            "Previous draft had invalid/unsupported citations. Fix all [n] markers or reply I do not know.",
        });
        check = verifyCitations(answer, results);
      }

      refused = /^i do not know/i.test(answer.trim());
    }

    const latencyMs = Date.now() - start;
    const confidence = computeConfidence(results, check, refused);

    await AskLog.create({
      question,
      refused,
      confidence,
      latencyMs,
      chunkIds: results.map((r) => r.chunk._id),
      citationValid: check.valid,
    });

    const citations = [...new Set(check.indices)]
      .filter((idx) => idx >= 1 && idx <= results.length)
      .map((idx) => {
        const c = results[idx - 1].chunk;
        return {
          index: idx,
          documentId: c.documentId,
          chunkIndex: c.chunkIndex,
          section: c.section,
          snippet: c.text,
        };
      });

    return res.json({ answer, refused, confidence, latencyMs, citations });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
