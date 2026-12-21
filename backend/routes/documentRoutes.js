// traffic map for document endpoints
const express = require("express");
const router = express.Router(); // modular express router object 
const { upload } = require("../middleware/uploadMiddleware");
const {
  createDocument,
  uploadDocument,
  getDocumentImage,
} = require("../controllers/documentController");

router.post("/documents", createDocument);
router.post("/documents/upload", upload.single("file"), uploadDocument);
router.get("/documents/:id/image", getDocumentImage);

module.exports = router;

