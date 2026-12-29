const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.resolve(__dirname, "..");
require(path.join(REPO_ROOT, "backend", "node_modules", "dotenv")).config({
  path: path.join(REPO_ROOT, "backend", ".env"),
});

const { runDocumentExtraction } = require(path.join(
  REPO_ROOT,
  "backend",
  "services",
  "pipelineService"
));
const {
  invoiceExtractionSchema,
  normalizeExtractionPayload,
} = require(path.join(
  REPO_ROOT,
  "backend",
  "services",
  "extractionRetryService"
));
const { validateAndRouteInvoice } = require(path.join(
  REPO_ROOT,
  "backend",
  "services",
  "validationService"
));

const MANIFEST_PATH = path.join(__dirname, "manifest.json");
const REPORT_DIR = path.join(__dirname, "reports");

const SCORED_FIELDS = [
  "vendorName",
  "invoiceNumber",
  "invoiceDate",
  "dueDate",
  "currency",
  "subtotal",
  "tax",
  "total",
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseArgs(argv) {
  const opts = {
    limit: null,
    delayMs: Number(process.env.EVAL_DELAY_MS ?? 2000),
    maxRetries: Number(process.env.EVAL_MAX_RETRIES ?? 3),
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--limit" && argv[i + 1] !== undefined) {
      opts.limit = Number(argv[++i]);
    } else if (arg.startsWith("--limit=")) {
      opts.limit = Number(arg.split("=")[1]);
    } else if (arg === "--delay-ms" && argv[i + 1] !== undefined) {
      opts.delayMs = Number(argv[++i]);
    } else if (arg.startsWith("--delay-ms=")) {
      opts.delayMs = Number(arg.split("=")[1]);
    } else if (arg === "--max-retries" && argv[i + 1] !== undefined) {
      opts.maxRetries = Number(argv[++i]);
    } else if (arg.startsWith("--max-retries=")) {
      opts.maxRetries = Number(arg.split("=")[1]);
    }
  }

  return opts;
}

function valuesMatch(extractedVal, truthVal) {
  if (truthVal === null || truthVal === undefined) {
    return extractedVal === null || extractedVal === undefined || extractedVal === "";
  }
  if (typeof truthVal === "number") {
    const num = Number(extractedVal);
    return Number.isFinite(num) && Math.abs(num - truthVal) <= 0.01;
  }
  return (
    String(extractedVal ?? "").trim().toLowerCase() ===
    String(truthVal).trim().toLowerCase()
  );
}

function scoreExtraction(data, truth) {
  if (!data || !truth) {
    return { matched: 0, total: SCORED_FIELDS.length, mismatches: [] };
  }
  const mismatches = [];
  let matched = 0;
  for (const field of SCORED_FIELDS) {
    const actual = data[field]?.value ?? null;
    const expected = truth[field] ?? null;
    if (valuesMatch(actual, expected)) {
      matched += 1;
    } else {
      mismatches.push({ field, expected, actual });
    }
  }
  return { matched, total: SCORED_FIELDS.length, mismatches };
}

function classifyFailure(outcome, score) {
  if (!outcome.ok) {
    const err = String(outcome.error || "");
    if (err.includes("Schema validation failed")) return "schema";
    return "error";
  }
  if (score.mismatches.length > 0) return "misread";
  if ((outcome.routing?.issues?.length ?? 0) > 0) return "rule";
  return null;
}

function runDryCheck(absImagePath, truth) {
  if (!fs.existsSync(absImagePath)) {
    return {
      ok: false,
      attempts: 0,
      rawReply: "",
      error: `Missing image file: ${absImagePath}`,
    };
  }
  if (!truth) {
    return {
      ok: false,
      attempts: 0,
      rawReply: "",
      error: "Missing truth JSON fixture",
    };
  }

  // Exercise the exact normalization, Zod validation, and routing pipeline on a fixture payload.
  const fixtureRaw = {
    vendor_name: truth.vendorName ?? null,
    invoice_no: truth.invoiceNumber ?? null,
    invoice_date: truth.invoiceDate ?? null,
    due_date: truth.dueDate ?? null,
    currency: truth.currency ?? null,
    subtotal: truth.subtotal ?? null,
    tax: truth.tax ?? null,
    total: truth.total ?? null,
    line_items: [
      {
        description: "Fixture line item",
        qty: 1,
        unitPrice: truth.subtotal ?? 0,
        lineTotal: truth.subtotal ?? 0,
      },
    ],
  };

  const normalized = normalizeExtractionPayload(fixtureRaw);
  const validated = invoiceExtractionSchema.safeParse(normalized);
  if (!validated.success) {
    return {
      ok: false,
      attempts: 1,
      rawReply: JSON.stringify(fixtureRaw),
      error: "Schema validation failed on dry-run fixture",
    };
  }

  const routing = validateAndRouteInvoice(validated.data);
  return {
    ok: true,
    attempts: 1,
    rawReply: JSON.stringify(fixtureRaw),
    usage: { promptTokenCount: 0, candidatesTokenCount: 0 },
    data: validated.data,
    routing,
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  const allTuning = manifest.filter((entry) => entry.split === "tuning");
  const sealedCount = manifest.filter((entry) => entry.split === "sealed").length;
  const tuningItems =
    Number.isFinite(opts.limit) && opts.limit > 0
      ? allTuning.slice(0, opts.limit)
      : allTuning;

  const jsonlPath = path.join(
    REPORT_DIR,
    opts.dryRun ? "dry_run_report.jsonl" : "tuning_report.jsonl"
  );
  const summaryPath = path.join(
    REPORT_DIR,
    opts.dryRun ? "dry_run_summary.json" : "tuning_summary.json"
  );

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(jsonlPath, "", "utf8");

  console.log(
    `Running ${tuningItems.length} tuning invoices (dryRun=${opts.dryRun}, delayMs=${opts.delayMs}, skipping ${sealedCount} sealed items)...`
  );

  const summary = {
    ranAt: new Date().toISOString(),
    dryRun: opts.dryRun,
    model: process.env.GEMINI_MODEL || null,
    totalTuning: tuningItems.length,
    sealedSkipped: sealedCount,
    okCount: 0,
    failCount: 0,
    statusCounts: {},
    errorCounts: {},
    failureCategoryCounts: { misread: 0, schema: 0, rule: 0, error: 0 },
    totalAttempts: 0,
    avgLatencyMs: 0,
    fieldMatchRate: 0,
    worstFailures: [],
  };

  let totalLatencyMs = 0;
  let totalFieldsMatched = 0;
  let totalFieldsScored = 0;
  const candidatesForWorst = [];

  for (let i = 0; i < tuningItems.length; i++) {
    const item = tuningItems[i];
    const absImagePath = path.resolve(REPO_ROOT, item.imagePath);
    const absTruthPath = path.resolve(REPO_ROOT, item.truthPath);
    const truth = fs.existsSync(absTruthPath)
      ? JSON.parse(fs.readFileSync(absTruthPath, "utf8"))
      : null;

    const started = Date.now();
    let outcome;
    let thrownError = null;

    try {
      outcome = opts.dryRun
        ? runDryCheck(absImagePath, truth)
        : await runDocumentExtraction(absImagePath, {
            maxRetries: opts.maxRetries,
            timeoutMs: 60000,
          });
    } catch (err) {
      thrownError = err.message || String(err);
      outcome = {
        ok: false,
        attempts: 0,
        rawReply: "",
        error: thrownError,
      };
    }

    const latencyMs = Date.now() - started;
    totalLatencyMs += latencyMs;
    summary.totalAttempts += outcome.attempts ?? 0;

    const score = scoreExtraction(outcome.data, truth);
    if (outcome.ok && truth) {
      totalFieldsMatched += score.matched;
      totalFieldsScored += score.total;
    }

    const failureCategory = classifyFailure(outcome, score);
    if (failureCategory) {
      summary.failureCategoryCounts[failureCategory] =
        (summary.failureCategoryCounts[failureCategory] || 0) + 1;
      candidatesForWorst.push({
        id: item.id,
        difficulty: item.difficulty,
        mutations: item.mutations,
        category: failureCategory,
        status: outcome.ok ? outcome.routing?.status || "extracted" : "failed",
        mismatches: score.mismatches,
        issues: outcome.routing?.issues ?? [],
        error: outcome.error ?? thrownError ?? null,
      });
    }

    if (outcome.ok) {
      summary.okCount += 1;
      const st = outcome.routing?.status || "extracted";
      summary.statusCounts[st] = (summary.statusCounts[st] || 0) + 1;
    } else {
      summary.failCount += 1;
      const errKey = String(outcome.error || "unknown_error").slice(0, 80);
      summary.errorCounts[errKey] = (summary.errorCounts[errKey] || 0) + 1;
      summary.statusCounts.failed = (summary.statusCounts.failed || 0) + 1;
    }

    const record = {
      id: item.id,
      split: item.split,
      difficulty: item.difficulty,
      mutations: item.mutations,
      imagePath: item.imagePath,
      ok: Boolean(outcome.ok),
      attempts: outcome.attempts ?? 0,
      latencyMs,
      routing: outcome.routing ?? null,
      usage: outcome.usage ?? null,
      data: outcome.data ?? null,
      truth,
      score,
      failureCategory,
      rawReply: outcome.rawReply ?? "",
      error: outcome.error ?? thrownError ?? null,
      errorDetail: outcome.errorDetail ?? outcome.error ?? thrownError ?? null,
    };

    fs.appendFileSync(jsonlPath, `${JSON.stringify(record)}\n`, "utf8");
    console.log(
      `[${i + 1}/${tuningItems.length}] ${item.id} (${item.difficulty}) -> ok=${record.ok} status=${record.routing?.status ?? "failed"} matched=${score.matched}/${score.total} attempts=${record.attempts} (${latencyMs}ms)${record.error ? ` err=${record.error}` : ""}`
    );

    if (!opts.dryRun && i < tuningItems.length - 1 && opts.delayMs > 0) {
      await sleep(opts.delayMs);
    }
  }

  summary.avgLatencyMs = tuningItems.length
    ? Math.round(totalLatencyMs / tuningItems.length)
    : 0;
  summary.fieldMatchRate = totalFieldsScored
    ? Number((totalFieldsMatched / totalFieldsScored).toFixed(4))
    : 0;
  summary.worstFailures = candidatesForWorst
    .sort((a, b) => {
      const aScore = (a.error ? 100 : 0) + a.mismatches.length * 10 + a.issues.length;
      const bScore = (b.error ? 100 : 0) + b.mismatches.length * 10 + b.issues.length;
      return bScore - aScore;
    })
    .slice(0, 10);

  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), "utf8");
  console.log("Summary:", JSON.stringify(summary));
}

main().catch((err) => {
  console.error("Eval runner failed:", err);
  process.exit(1);
});
