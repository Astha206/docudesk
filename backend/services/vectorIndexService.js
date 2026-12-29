const Chunk = require("../models/chunk");
const { buildDocumentChunks } = require("./chunkService");
const { embedText, rankByCosine } = require("./embeddingService");

async function indexApprovedDocument(doc) {
  const drafts = buildDocumentChunks(doc);

  const embeddedChunks = [];
  for (const draft of drafts) {
    const embedding = await embedText(draft.text);
    embeddedChunks.push({ ...draft, embedding });
  }

  // Replace stale chunks on re-approval so edits never leave duplicate vectors.
  await Chunk.deleteMany({ documentId: doc._id });
  if (embeddedChunks.length > 0) {
    await Chunk.insertMany(embeddedChunks, { ordered: false });
  }

  return embeddedChunks.length;
}

async function searchVectorTopK(queryText, topK = 5) {
  const queryEmbedding = await embedText(queryText);
  const candidates = await Chunk.find({}, "documentId chunkIndex section text embedding").lean();
  return rankByCosine(queryEmbedding, candidates, topK);
}

module.exports = { indexApprovedDocument, searchVectorTopK };