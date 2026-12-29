
// decision maker for document endpoints

const Document = require("../models/document.js")
const AuditLog = require("../models/auditLog");
const { z } = require("zod");
const {createDocumentSchema} = require("../validators/documentValidator.js")
const {runDocumentExtraction} = require("../services/pipelineService")
const { indexApprovedDocument } = require("../services/vectorIndexService");
const { detectPromptInjection } = require("../middleware/safetyMiddleware");
const fs = require("fs");
const path = require("path") // 


// Validates metadata wtith zod then creates a document record directly in mongoDB
async function createDocument(req,res,next){
    try{

    const parsed = createDocumentSchema.safeParse(req.body)
    if(!parsed.success){
        return res.status(400).json({error : z.flattenError(parsed.error)}) // formats errors
    }

    const doc = await Document.create(parsed.data);
    res.status(201).json(doc)

    }

    catch(err){
        next(err); // passed to the 4 argument handler in server.js
    }

}


//verifies a file exists,
async function uploadDocument(req,res,next){
    try{
        if(!req.file){
            return res.status(400).json({error:"Please upload a JPG or PNG file"});
        }
    
    // standard multer properties 
    const doc = await Document.create({
    originalName: req.file.originalname,
      filePath: req.file.path,
      mimeType: req.file.mimetype,
      status: "uploaded",

    })
    res.status(201).json(doc)
    }
    catch(err){
        next(err);


    }
}

// Fetches the document record by :id and streams its stored file from disk.
async function getDocumentImage(req,res,next){
    try{
        const doc = await Document.findById(req.params.id);
        if(!doc){
            return res.status(404).json({error:"Document not found"})
        }
        const candidates = [
            path.resolve(doc.filePath),
            path.resolve(__dirname, "..", "..", doc.filePath),
        ];
        const resolved = candidates.find((p) => fs.existsSync(p));
        if (!resolved) {
            return res.status(404).json({ error: "Document image file not found on disk" });
        }
        res.sendFile(resolved);
    }
    catch(err){
        next(err);
        
    }
}


// Returns all stored documents newest-first for the documents list / UI refresh.
async function listDocuments(req,res,next){
     try{
        const docs = await Document.find().sort({createdAt:-1})
        res.json(docs);
    }

     catch(err){
        next(err)
    }
}


async function extractDocument(req,res,next){
    try{
        const existing = await Document.findById(req.params.id);
        if(!existing) return res.status(404).json({error :"Document not found"});

        const doc = await Document.findOneAndUpdate(
          { _id: req.params.id, status: { $ne: "processing" } },
          { $set: { status: "processing" } },
          { new: true }
        );
        if (!doc) {
          return res.status(409).json({ error: "Extraction already in progress" });
        }

       const started = Date.now();
       let outcome;
       try {
         outcome = await runDocumentExtraction(doc.filePath);
       } catch (extractErr) {
         doc.status = "failed";
         await doc.save();
         return next(extractErr);
       }
       const latencyMs = Date.now() - started;

       if(!outcome || !outcome.ok) {
        doc.status = "failed";
        doc.extraction = {
        promptVersion: outcome?.promptVersion,
        model: outcome?.model,
        latencyMs,
        attempts: outcome?.attempts,
        rawReply: outcome?.rawReply,

        };
        await doc.save();
        return res.status(422).json({
          error: outcome?.error || "Extraction failed",
          errorDetail: outcome?.errorDetail ?? null,
          document: doc,
        });
       }

       doc.extraction ={
      fields: outcome.data,
      promptVersion: outcome.promptVersion,
      model: outcome.model,
      tokensIn: outcome.usage?.promptTokenCount ?? outcome.usage?.prompt_tokens ?? null,
      tokensOut: outcome.usage?.candidatesTokenCount ?? outcome.usage?.completion_tokens ?? null,
      estimatedCost: outcome.estimatedCost ?? 0,
      latencyMs,
      attempts: outcome.attempts,
      rawReply: outcome.rawReply,

       };

       const issues = [...(outcome.routing?.issues ?? [])];
       const suspicion =
         detectPromptInjection(outcome.rawReply) ||
         detectPromptInjection(JSON.stringify(outcome.data || {}));

       if (suspicion) {
         console.warn(`[safety] Prompt injection pattern detected in document ${doc._id}`);
         issues.push({
           rule: "prompt_injection",
           severity: "warning",
           message: "Suspicious instruction-like text detected in extracted document",
         });
       }

       doc.routingIssues = issues;
       doc.status = suspicion && outcome.routing?.status === "auto_approved"
         ? "needs_review"
         : outcome.routing?.status || "extracted";
       await doc.save();

       res.status(200).json(doc);

    }

    catch(err){
        next(err);
    }
}

async function updateDocumentFields(req, res, next) {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: "Document not found" });

    const updates = req.body?.fields ?? {};
    const currentFields = doc.extraction?.fields ?? {};
    const logs = [];

    for (const [key, nextVal] of Object.entries(updates)) {
      const existing = currentFields[key];
      const hasConfidence = existing && typeof existing === "object" && "confidence" in existing;
      const oldValue = hasConfidence ? existing.value : existing ?? null;

      currentFields[key] = hasConfidence
        ? { ...existing, value: nextVal }
        : { value: nextVal, confidence: 1 };

      logs.push({
        documentId: doc._id,
        action: "field_edit",
        field: key,
        oldValue,
        newValue: nextVal,
        actor: req.user?.email || req.body?.actor || "reviewer",
      });
    }

    doc.extraction = { ...(doc.extraction || {}), fields: currentFields };
    doc.markModified("extraction.fields");
    await doc.save();
    if (logs.length) await AuditLog.insertMany(logs);

    res.json(doc);
  } catch (err) {
    next(err);
  }
}

async function approveDocument(req, res, next) {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: "Document not found" });

    const prevStatus = doc.status;
    doc.status = "approved";
    await doc.save();

    let indexedChunks = 0;
    try {
      indexedChunks = await indexApprovedDocument(doc);
    } catch (err) {
      console.error("Failed to index approved document:", err.message);
    }



    await AuditLog.create({
      documentId: doc._id,
      action: "approved",
      oldValue: prevStatus,
      newValue: "approved",
      actor: req.user?.email || req.body?.actor || "reviewer",
    });

    return res.json({
      document: doc,
      indexedChunks,
    });
  } catch (err) {
    next(err);
  }
}

async function rejectDocument(req, res, next) {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: "Document not found" });

    const prevStatus = doc.status;
    doc.status = "rejected";
    await doc.save();

    await AuditLog.create({
      documentId: doc._id,
      action: "rejected",
      oldValue: prevStatus,
      newValue: "rejected",
      actor: req.user?.email || req.body?.actor || "reviewer",
    });

    res.json(doc);
  } catch (err) {
    next(err);
  }
}

async function getDocumentAudit(req, res, next) {
  try {
    const logs = await AuditLog.find({ documentId: req.params.id }).sort({ createdAt: -1 });
    res.json(logs);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createDocument,
  uploadDocument,
  getDocumentImage,
  extractDocument,
  listDocuments,
  updateDocumentFields,
  approveDocument,
  rejectDocument,
  getDocumentAudit,
};