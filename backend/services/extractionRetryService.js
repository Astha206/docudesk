


const {z} = require("zod");

//Zod schema for a single extracted invoice field returned by AI model
const fieldSchema = z.object({
    // union - must match at least one of the schemas in this array - string/number
    // nullable() allows null, not undefined
    value : z.union([z.string(),z.number()]).nullable(),
    //Model's self-reported certainty score clamped to [0, 1].
    confidence : z.number().min(0).max(1),

})


// Validates one row inside the invoice's line-items table
const itemSchema = z.object({
    description : z.string().nullable(),
    quantity : z.number().nullable(),
    unitPrice : z.number().nullable(),
    lineTotal : z.number().nullable(),

})


// Enforces the full extracted invoice shape
const invoiceExtractionSchema = z.object({
  vendorName: fieldSchema,
  invoiceNumber: fieldSchema,
  invoiceDate: fieldSchema,
  dueDate: fieldSchema,
  currency: fieldSchema,
  items: z.array(itemSchema),
  subtotal: fieldSchema,
  tax: fieldSchema,
  total: fieldSchema,
})


// Removes outer ``` / ```json markdown fences (opening and closing) so formatting alone doesn't fail JSON.parse.
// trim - trims trailing whitespaces/newlines 
function stripFences(text){
    return text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
}

const SCALAR_FIELD_KEYS = [
    "vendorName",
    "invoiceNumber",
    "invoiceDate",
    "dueDate",
    "currency",
    "subtotal",
    "tax",
    "total",
];

const KEY_ALIASES = {
    vendorName: ["vendor_name", "vendor"],
    invoiceNumber: ["invoice_number", "invoice_no", "invoiceNo", "invoice_id"],
    invoiceDate: ["invoice_date", "date"],
    dueDate: ["due_date"],
    currency: ["currency_code"],
    subtotal: ["sub_total"],
    tax: ["tax_amount", "vat", "gst"],
    total: ["total_amount", "grand_total", "amount_due"],
    items: ["line_items", "lineItems"],
};

function toNumberOrNull(val){
    if(typeof val === "number") return Number.isFinite(val) ? val : null;
    if(typeof val === "string"){
        const trimmed = val.trim().replace(/,/g, "");
        if(!trimmed) return null;
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
}

function normalizeFieldEntry(raw){
    if(raw !== null && typeof raw === "object" && !Array.isArray(raw)){
        const rawValue = raw.value;
        const value =
            rawValue === undefined || rawValue === null
                ? null
                : typeof rawValue === "string" || typeof rawValue === "number"
                  ? (typeof rawValue === "number" && !Number.isFinite(rawValue) ? null : rawValue)
                  : String(rawValue);
        const rawConf = typeof raw.confidence === "string" ? Number(raw.confidence) : raw.confidence;
        const confidence =
            typeof rawConf === "number" && Number.isFinite(rawConf)
                ? Math.min(1, Math.max(0, rawConf))
                : 0.5;
        return { value, confidence };
    }
    const value =
        raw === undefined || raw === null
            ? null
            : typeof raw === "string" || typeof raw === "number"
              ? (typeof raw === "number" && !Number.isFinite(raw) ? null : raw)
              : String(raw);
    return { value, confidence: 0.5 };
}

function normalizeExtractionPayload(raw){
    if(!raw || typeof raw !== "object" || Array.isArray(raw)){
        return {};
    }

    const pick = (canonical) => {
        if(raw[canonical] !== undefined) return raw[canonical];
        for(const alias of KEY_ALIASES[canonical] ?? []){
            if(raw[alias] !== undefined) return raw[alias];
        }
        return undefined;
    };

    const normalized = {};
    for(const key of SCALAR_FIELD_KEYS){
        normalized[key] = normalizeFieldEntry(pick(key));
    }

    const rawItems = pick("items");
    normalized.items = Array.isArray(rawItems)
        ? rawItems
              .filter((item) => item && typeof item === "object")
              .map((item) => ({
                  description:
                      item.description !== undefined && item.description !== null
                          ? String(item.description)
                          : item.name !== undefined && item.name !== null
                            ? String(item.name)
                            : null,
                  quantity: toNumberOrNull(item.quantity ?? item.qty),
                  unitPrice: toNumberOrNull(item.unitPrice ?? item.unit_price ?? item.price),
                  lineTotal: toNumberOrNull(
                      item.lineTotal ?? item.line_total ?? item.amount ?? item.total
                  ),
              }))
        : [];

    return normalized;
}


// Wraps setTimeout in a Promise so async retry loops can pause for backoff delays with await.
// setTimeout - pass a callback function (resolve) that runs after ms 
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve,ms));


function formatTimeoutError({ timeoutMs, totalBudgetMs, attempt, maxAttempts, budgetExhausted, priorError }) {
    const scope = budgetExhausted
        ? `exceeded ${totalBudgetMs}ms total budget`
        : `exceeded ${timeoutMs}ms per-attempt timeout`;
    const prior = priorError ? `; prior error: ${priorError}` : "";
    return `Extraction timed out (${scope}, attempt ${attempt}/${maxAttempts}${prior})`;
}

// 
async function extractWithRetries(callModel,{maxRetries=2,timeoutMs = 60000, totalBudgetMs = 120000} = {}) {// default second arg if nothing is passed while calling the function 

    // Error message from the previous attempt, appended to the next retry prompt.
    let feedback = "";


    // Latest raw model output, preserved for debugging/storage even on failure.
    let lastRawReply = "";
    let lastNonTimeoutError = "";
    const startedAt = Date.now();
    const maxAttempts = maxRetries + 1;
    

    for(let attempt =1;attempt <= maxAttempts;attempt++){
        const remainingBudgetMs = totalBudgetMs - (Date.now() - startedAt);
        if (remainingBudgetMs <= 0) {
            return {
                ok: false,
                attempts: attempt - 1,
                rawReply: lastRawReply,
                error: formatTimeoutError({
                    timeoutMs,
                    totalBudgetMs,
                    attempt: attempt - 1,
                    maxAttempts,
                    budgetExhausted: true,
                    priorError: lastNonTimeoutError,
                }),
                errorDetail: lastNonTimeoutError || `Exceeded ${totalBudgetMs}ms total extraction budget`,
            };
        }

        const attemptTimeoutMs = Math.min(timeoutMs, remainingBudgetMs);
        const controller = new AbortController(); // built-in cancellation controller class for canceling an ongoing network request.
        // keeps one slow Gemini call from freezing your entire request pipeline.


        // Starts a per-attempt timeout that aborts the in-flight request if it exceeds attemptTimeoutMs.
        const timer = setTimeout(() => controller.abort(),attemptTimeoutMs);




        try {
            // controller.signal - built-in boolean/event object (AbortSignal) that starts as aborted: false.
            // becomes true at the exact moment controller.abort() runs
            
            const result = await callModel ({feedback,signal : controller.signal}); // callModel returns an object 
            clearTimeout(timer); // built-in function that cancels the pending setTimeout timer stored in timer

            lastRawReply = result?.rawReply ?? ""; 

            const parsedJson = JSON.parse(stripFences(lastRawReply));
            const normalizedJson = normalizeExtractionPayload(parsedJson);
            //safeParse is a Zod schema method that validates normalizedJson against invoiceExtractionSchema
            const validated = invoiceExtractionSchema.safeParse(normalizedJson)


            if(validated.success){
                return {
                    ok : true,
                    attempts : attempt,
                    rawReply : lastRawReply,
                    data : validated.data,
                    usage : result.usage ?? {}, // oken/usage metadata from the model call
                };
            }

            feedback = `Schema validation failed: ${JSON.stringify(z.flattenError(validated.error))}`;
            lastNonTimeoutError = feedback;

            if(attempt > maxRetries){
                return {
                    ok: false,
                    attempts: attempt,
                    rawReply: lastRawReply,
                    error: feedback,
                    errorDetail: feedback,
                };
            }

        }

        catch(err){
            clearTimeout(timer);
            //
            const isRateLimit = err.status === 429 || String(err.message).includes("429"); // 429 is the standard HTTP status code for Too Many Requests
            const isTransientServer = [502, 503, 504].includes(err.status) || /\b50[234]\b/.test(String(err.message));
            const isTimeout = err.name === "AbortError"; // Checks if the error came from controller.abort() firing on timeout.
            if (!isTimeout && err?.message) {
                lastNonTimeoutError = err.message;
            }
            const budgetExhausted = Date.now() - startedAt >= totalBudgetMs;

            if(attempt > maxRetries || err.isDailyQuota || (isTimeout && budgetExhausted)){
                const errorMsg = isTimeout
                    ? formatTimeoutError({
                        timeoutMs,
                        totalBudgetMs,
                        attempt,
                        maxAttempts,
                        budgetExhausted,
                        priorError: lastNonTimeoutError,
                    })
                    : isRateLimit
                      ? "rate_limited"
                      : err.message;
                return {
                    ok:false,
                    attempts :attempt,
                    rawReply : lastRawReply,
                    error : errorMsg,
                    errorDetail: isTimeout ? (lastNonTimeoutError || err.message) : err.message,
                }
            }
            
        
        // Doubles the retry delay each attempt (2s base for 429/503 transient errors, 0.5s otherwise), honoring Retry-After if present.
        const defaultBackoffMs = (isRateLimit || isTransientServer ? 2000 : 500)*2**(attempt-1);
        const retryAfterMs = Number.isFinite(err.retryAfterMs) ? Math.min(err.retryAfterMs, 60000) : 0;
        const backoffMs = Math.max(defaultBackoffMs, retryAfterMs);
        const remainingBeforeSleep = totalBudgetMs - (Date.now() - startedAt);
        if (remainingBeforeSleep <= 0 || backoffMs >= remainingBeforeSleep) {
            return {
                ok: false,
                attempts: attempt,
                rawReply: lastRawReply,
                error: formatTimeoutError({
                    timeoutMs,
                    totalBudgetMs,
                    attempt,
                    maxAttempts,
                    budgetExhausted: true,
                    priorError: lastNonTimeoutError,
                }),
                errorDetail: lastNonTimeoutError || err.message,
            };
        }
        await sleep(backoffMs); // // Pauses before the next retry attempt to reduce load on the model API.
        feedback = `Previous reply was invalid (${err.message}). Return ONLY valid JSON matching the schema.`


        }

    }

    return {
        ok: false,
        attempts: 0,
        rawReply: lastRawReply,
        error: feedback || "Extraction failed",
        errorDetail: lastNonTimeoutError || feedback || "Extraction failed",
    };
}


module.exports = { invoiceExtractionSchema, extractWithRetries, normalizeExtractionPayload };



