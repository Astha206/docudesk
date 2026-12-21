// Zod request-body validator for POST /documents

const {z} = require("zod");


//Zod schema-builder method - creates an object validator.
const createDocumentSchema = z.object({
    // Required non-empty strings with custom error messages.
    originalName : z.string().min(1,"original name is required"),
    filePath : z.string().min(1,"filePath is required."),
    // Optional enum: if provided, must match one of the allowed pipeline statuses.
    status : z.enum(["uploaded", "processing", "auto_approved", "needs_review", "failed"]).optional()

})

module.exports = { createDocumentSchema }; // destructuring 