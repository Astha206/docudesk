// traffic map for document endpoints
const express = require("express");
const router = express.Router(); // modular express router object 
const { upload } = require("../middleware/uploadMiddleware");
const { requireAuth } = require("../middleware/authMiddleware");
const { rateLimit } = require("../middleware/safetyMiddleware");
const {
  createDocument,
  uploadDocument,
  getDocumentImage,
  listDocuments,
  extractDocument,
  updateDocumentFields,
  approveDocument,
  rejectDocument,
  getDocumentAudit,
} = require("../controllers/documentController");

router.post("/documents", createDocument);
router.post("/documents/upload", rateLimit(), upload.single("file"), uploadDocument);
router.get("/documents/:id/image", getDocumentImage);

// List all documents (newest first) for the UI/client.
router.get("/documents", listDocuments);

// Run the extraction + retry + persistence pipeline for a single document.
router.post("/documents/:id/extract", requireAuth, rateLimit(), extractDocument);

router.patch("/documents/:id/fields", requireAuth, updateDocumentFields);
router.post("/documents/:id/approve", requireAuth, approveDocument);
router.post("/documents/:id/reject", requireAuth, rejectDocument);
router.get("/documents/:id/audit", requireAuth, getDocumentAudit);

module.exports = router;

