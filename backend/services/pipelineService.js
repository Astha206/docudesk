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

async function runDocumentExtraction(filePath, options = {}) {
  const mimeType = guessMimeType(filePath);
  const retryOptions = {
    timeoutMs: 60000,
    totalBudgetMs: 120000,
    ...options,
  };

  const outcome = await extractWithRetries(async ({ feedback, signal }) => {
    const promptSuffix = feedback ? `Fix this issue: ${feedback}` : "";
    const res = await extractInvoiceFromImage(filePath, mimeType, promptSuffix, { signal });
    return {
      rawReply: res.rawReply,
      usage: res.usageMetadata ?? {},
      meta: res,
    };
  }, retryOptions);

  if (!outcome || !outcome.ok) {
    return {
      ok: false,
      promptVersion: PROMPT_VERSION,
      model: process.env.GEMINI_MODEL,
      attempts: outcome?.attempts ?? 0,
      rawReply: outcome?.rawReply ?? "",
      error: outcome?.error ?? "Extraction failed",
      errorDetail: outcome?.errorDetail ?? outcome?.error ?? "Extraction failed",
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