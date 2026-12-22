// traffic map for document endpoints
const express = require("express");
const router = express.Router(); // modular express router object 
const { upload } = require("../middleware/uploadMiddleware");
const {
  createDocument,
  uploadDocument,
  getDocumentImage,
  listDocuments,
  extractDocument,
} = require("../controllers/documentController");

router.post("/documents", createDocument);
router.post("/documents/upload", upload.single("file"), uploadDocument);
router.get("/documents/:id/image", getDocumentImage);

// List all documents (newest first) for the UI/client.
router.get("/documents", listDocuments);

// Run the extraction + retry + persistence pipeline for a single document.
router.post("/documents/:id/extract", extractDocument);

module.exports = router;

