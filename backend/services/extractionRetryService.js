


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


// Wraps setTimeout in a Promise so async retry loops can pause for backoff delays with await.
// setTimeout - pass a callback function (resolve) that runs after ms 
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve,ms));


// 
async function extractWithRetries(callModel,{maxRetries=2,timeoutMs = 20000} = {}) {// default second arg if nothing is passed while calling the function 

    // Error message from the previous attempt, appended to the next retry prompt.
    let feedback = "";


    // Latest raw model output, preserved for debugging/storage even on failure.
    let lastRawReply = "";
    

    for(let attempt =1;attempt <= maxRetries+1;attempt++){

        const controller = new AbortController(); // built-in cancellation controller class for canceling an ongoing network request.
        // keeps one slow Gemini call from freezing your entire request pipeline.


        // Starts a per-attempt timeout that aborts the in-flight request if it exceeds timeoutMs.
        const timer = setTimeout(() => controller.abort(),timeoutMs);




        try {
            // controller.signal - built-in boolean/event object (AbortSignal) that starts as aborted: false.
            // becomes true at the exact moment controller.abort() runs
            
            const result = await callModel ({feedback,signal : controller.signal}); // callModel returns an object 
            clearTimeout(timer); // built-in function that cancels the pending setTimeout timer stored in timer

            lastRawReply = result.rawReply ?? ""; 

            const parsedJson = JSON.parse(stripFences(lastRawReply));
            //safeParse is a Zod schema method that validates parsedJson against invoiceExtractionSchema
            const validated = invoiceExtractionSchema.safeParse(parsedJson)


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

        }

        catch(err){
            clearTimeout(timer);
            //
            const isRateLimit = err.status === 429 || String(err.message).includes("429"); // 429 is the standard HTTP status code for Too Many Requests
            const isTimeout = err.name === "AbortError"; // Checks if the error came from controller.abort() firing on timeout.

            if(attempt > maxRetries){
                return {
                    ok:false,
                    attempts :attempt,
                    rawReply : lastRawReply,
                    // chained ternary operators (condition ? valueIfTrue : valueIfFalse
                    error : isTimeout ? "timeout" : isRateLimit ? "rate_limited" : err.message, 
                }
            }
            
        
        // Doubles the retry delay each attempt (1.5s base for 429 rate limits, 0.5s otherwise).
        const backoffMs = (isRateLimit ? 1500 : 500)*2**(attempt-1);
        await sleep(backoffMs); // // Pauses before the next retry attempt to reduce load on the model API.
        feedback = `Previous reply was invalid (${err.message}). Return ONLY valid JSON matching the schema.`


        }

    }
}


module.exports = { invoiceExtractionSchema, extractWithRetries };



