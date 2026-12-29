function unwrapField(field) {
  if (field && typeof field === "object" && "value" in field) {
    return field.value;
  }
  return field;
}

// Turns an approved invoice document into self-contained text chunks for RAG.
function buildDocumentChunks(doc) {
  const extracted = doc.extraction?.fields || doc.extractedData || {};
  const invoiceLabel = unwrapField(extracted.invoiceNumber) ?? String(doc._id);

  // Chunk 0: high-level summary so queries about vendor, dates, or totals match cleanly.
  const summaryText = [
    `Vendor: ${unwrapField(extracted.vendorName) ?? "unknown"}`,
    `Invoice #: ${invoiceLabel}`,
    `Date: ${unwrapField(extracted.invoiceDate) ?? "unknown"}`,
    `Due Date: ${unwrapField(extracted.dueDate) ?? "unknown"}`,
    `Currency: ${unwrapField(extracted.currency) ?? "unknown"}`,
    `Subtotal: ${unwrapField(extracted.subtotal) ?? "unknown"}`,
    `Tax: ${unwrapField(extracted.tax) ?? "unknown"}`,
    `Total: ${unwrapField(extracted.total) ?? "unknown"}`,
  ].join(" | ");

  const chunks = [
    {
      documentId: doc._id,
      chunkIndex: 0,
      section: "summary",
      text: summaryText,
    },
  ];

  // Subsequent chunks: group line items in batches of 5 while repeating the invoice label.
  const rawItems =
    extracted.items ?? doc.extraction?.items ?? doc.extractedData?.items ?? [];
  const items = Array.isArray(rawItems) ? rawItems : [];
  const batchSize = 5;

  for (let i = 0; i < items.length; i += batchSize) {
    const lines = items.slice(i, i + batchSize).map((item, idx) => {
      const n = i + idx + 1;
      const desc = unwrapField(item.description) ?? "item";
      const qty = unwrapField(item.quantity) ?? unwrapField(item.qty) ?? "?";
      const unit = unwrapField(item.unitPrice) ?? "?";
      const total = unwrapField(item.lineTotal) ?? "?";
      return `${n}. ${desc} (qty: ${qty}, unit: ${unit}, total: ${total})`;
    });

    chunks.push({
      documentId: doc._id,
      chunkIndex: chunks.length,
      section: "line_items",
      text: `Invoice ${invoiceLabel} items:\n${lines.join("\n")}`,
    });
  }

  return chunks;
}

module.exports = { buildDocumentChunks };
