const path = require("path");
const { PROMPT_VERSION, extractInvoiceFromImage } = require("./extractionService");
const { extractWithRetries } = require("./extractionRetryService");
const { validateAndRouteInvoice } = require("./validationService");

function guessMimeType(filePath) {
  // Node's built-in path module grabs the file extension including the leading dot.
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  return "image/png";
}

async function runDocumentExtraction(filePath) {
  const mimeType = guessMimeType(filePath);

  const outcome = await extractWithRetries(async ({ feedback }) => {
    const promptSuffix = feedback ? `Fix this issue: ${feedback}` : "";
    const res = await extractInvoiceFromImage(filePath, mimeType, promptSuffix);
    return {
      rawReply: res.rawReply,
      usage: res.usageMetadata ?? {},
      meta: res,
    };
  });

  if (!outcome || !outcome.ok) {
    return {
      ok: false,
      promptVersion: PROMPT_VERSION,
      model: process.env.GEMINI_MODEL,
      attempts: outcome?.attempts ?? 0,
      rawReply: outcome?.rawReply ?? "",
      error: outcome?.error ?? "Extraction failed",
    };
  }

  const routing = validateAndRouteInvoice(outcome.data);

  return {
    ok: true,
    promptVersion: PROMPT_VERSION,
    model: process.env.GEMINI_MODEL,
    attempts: outcome.attempts,
    rawReply: outcome.rawReply,
    usage: outcome.usage ?? {},
    data: outcome.data,
    routing,
  };
}

module.exports = { runDocumentExtraction };