const Chunk = require("../models/chunk");
const { embedText, rankByCosine } = require("./embeddingService");

const RRF_K = 60;

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function scoreKeyword(queryTokens, chunkText) {
  if (queryTokens.length === 0) return 0;
  const hay = String(chunkText || "").toLowerCase();
  const chunkTokens = new Set(tokenize(hay));

  let score = 0;
  for (const token of queryTokens) {
    if (hay.includes(token)) score += 2;
    if (chunkTokens.has(token)) score += 1;
  }
  return score;
}

function fuseWithRRF(vectorResults, keywordResults, topK = 6, k = RRF_K) {
  const scores = new Map();

  const addList = (results, sourceKey) => {
    results.forEach((item, idx) => {
      const id = String(item.chunk._id);
      const rank = idx + 1;
      const prev = scores.get(id) || {
        chunk: item.chunk,
        rrfScore: 0,
        vectorRank: null,
        keywordRank: null,
      };
      prev.rrfScore += 1 / (k + rank);
      if (sourceKey === "vector") prev.vectorRank = rank;
      if (sourceKey === "keyword") prev.keywordRank = rank;
      scores.set(id, prev);
    });
  };

  addList(vectorResults, "vector");
  addList(keywordResults, "keyword");

  return Array.from(scores.values())
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, topK);
}

async function hybridSearch(queryText, { topK = 6, candidateLimit = 20 } = {}) {
  const queryEmbedding = await embedText(queryText);
  const chunks = await Chunk.find({}, "documentId chunkIndex section text embedding").lean();

  const vectorRanked = rankByCosine(queryEmbedding, chunks, candidateLimit);

  const queryTokens = tokenize(queryText);
  const keywordRanked = chunks
    .map((chunk) => ({ chunk, score: scoreKeyword(queryTokens, chunk.text) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, candidateLimit);

  return fuseWithRRF(vectorRanked, keywordRanked, topK);
}

module.exports = { hybridSearch, fuseWithRRF, tokenize };
