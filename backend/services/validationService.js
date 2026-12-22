const ALLOWED_CURRENCIES = ["INR", "USD", "EUR", "GBP"];

function validateAndRouteInvoice(fields,{minConfidence = 0.85,reviewFloor = 0.5} = {}){
    const issues = [];
    const required = ["vendorName", "invoiceNumber", "invoiceDate", "total"];
    
    // 1. Required fields must be present and non-empty.
    for(const key of required){
        if(!fields?.[key]?.value){
            issues.push({
                rule: "required_field",
                severity: "error",
                message: `Missing ${key}`,

            })
        }
    }

    // 2. Warn on currencies outside the supported allowlist.
    const currency = fields?.currency?.value;
    if(currency && !ALLOWED_CURRENCIES.includes(currency)){
        issues.push({
        rule: "currency",
        severity: "warning",
        message: `Unexpected currency ${currency}`,
        });
    }

    // 3. Reject non-positive totals when a total value is provided.
    const totalVal = Number(fields?.total?.value);
    if(fields?.total?.value != null && (!Number.isFinite(totalVal) || totalVal <=  0)){
        issues.push({
      rule: "positive_total",
      severity: "error",
      message: "Total must be positive",
        });
    }

    //4.Check line-item sum + tax against total within a small tolerance
    const items = Array.isArray(fields?.items) ? fields.items : [];
    const lineSum = items.reduce((sum,item) =>sum + (Number(item.lineTotal) || 0),0);
    const taxVal = Number(fields?.tax?.value) || 0;
  if (items.length && Number.isFinite(totalVal) && Math.abs(lineSum + taxVal - totalVal) > 1) {
    issues.push({
      rule: "totals_match",
      severity: "warning",
      message: "Items + tax != total",
    });
  }

  // 5. Combine rule severities with the lowest confidence seen across key fields.
  const confidences = required
    .concat(["subtotal", "tax"])
    .map((k) => fields?.[k]?.confidence)
    .filter((c) => typeof c === "number");
  const minSeen = confidences.length ? Math.min(...confidences) : 0;

  const hasHardError = issues.some((i) => i.severity === "error");
  const hasWarning = issues.some((i) => i.severity === "warning");

  let status = "needs_review";
  if (hasHardError) status = "failed";
  else if (!hasWarning && minSeen >= minConfidence) status = "auto_approved";
  else if (minSeen < reviewFloor) status = "needs_review";

  return { status, issues };
}

module.exports = { validateAndRouteInvoice };




    




