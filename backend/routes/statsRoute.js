const express = require("express");
const Document = require("../models/document");
const AskLog = require("../models/askLog");

const router = express.Router();

router.get("/stats", async (req, res) => {
  const [totalDocs, approvedDocs, askLogs] = await Promise.all([
    Document.countDocuments(),
    Document.countDocuments({ status: "approved" }),
    AskLog.find({}, "refused confidence latencyMs citationValid").lean(),
  ]);

  const askCount = askLogs.length;
  const refusals = askLogs.filter((l) => l.refused).length;
  const avgLatencyMs = askCount
    ? Math.round(askLogs.reduce((s, l) => s + (l.latencyMs || 0), 0) / askCount)
    : 0;

  res.json({
    documents: { total: totalDocs, approved: approvedDocs },
    qa: {
      totalQueries: askCount,
      refusalRate: askCount ? Number((refusals / askCount).toFixed(2)) : 0,
      avgLatencyMs,
    },
  });
});

module.exports = router;
