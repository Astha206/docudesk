const express = require("express");
const router = express.Router();

const {createDocument} = require("../controllers/documentController.js")

router.post("/documents",createDocument)

module.exports = router;
