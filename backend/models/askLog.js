const mongoose = require("mongoose");

const askLogSchema = new mongoose.Schema(
  {
    question: { type: String, required: true },
    refused: { type: Boolean, default: false },
    confidence: { type: Number, default: 0 },
    latencyMs: { type: Number, required: true },
    chunkIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Chunk" }],
    citationValid: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("AskLog", askLogSchema);
