const buckets = new Map();

function rateLimit({ windowMs = 60_000, max = 30 } = {}) {
  return (req, res, next) => {
    const key = req.ip || "local";
    const now = Date.now();
    const entry = buckets.get(key) || { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + windowMs;
    }
    entry.count += 1;
    buckets.set(key, entry);
    if (entry.count > max) {
      return res.status(429).json({ error: "Rate limit exceeded" });
    }
    return next();
  };
}

function detectPromptInjection(text = "") {
  const patterns = [
    /ignore (all )?(previous|prior) instructions/i,
    /system prompt/i,
    /reveal .*api.?key/i,
    /override (validation|approval)/i,
  ];
  return patterns.some((re) => re.test(String(text)));
}

module.exports = { rateLimit, detectPromptInjection };
