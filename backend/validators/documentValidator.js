const {z} = require("zod");

const createDocumentSchema = z.object({
    originalName : z.string().min(1,"original name is required"),
    filePath : z.string().min(1,"filePath is required."),
    status : z.enum(["uploaded", "processing", "auto_approved", "needs_review", "failed"]).optional()

})

module.exports = { createDocumentSchema };