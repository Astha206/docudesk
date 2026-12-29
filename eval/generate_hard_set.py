import json  # Serialize ground-truth JSONs and manifest.json.
import shutil  # Copy baseline v1 invoice/JSON pairs into the unified dataset.
from pathlib import Path  # Cross-platform directory and file path handling.
from PIL import Image, ImageDraw, ImageFilter, ImageFont  # Image rendering & degradations.

V1_DIR = Path("eval/synthetic_v1")
OUT_DIR = Path("eval/synthetic_v2")
MANIFEST_PATH = Path("eval/manifest.json")

OUT_DIR.mkdir(parents=True, exist_ok=True)

# Deterministic 30 tuning / 10 sealed split: every 4th invoice (4, 8, ..., 40) is sealed.
SEALED_IDS = {i for i in range(4, 41, 4)}

CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "JPY"]
CATALOG = [
    ("Cloud Hosting Retainer", 1200),
    ("API Integration Hours", 500),
    ("Security Audit Package", 1500),
    ("Support SLA Add-on", 400),
]


def load_font(size: int, bold: bool = False):
    """Load a common TrueType font if available, else fall back to Pillow's default."""
    candidates = (
        [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "C:/Windows/Fonts/arialbd.ttf",
        ]
        if bold
        else [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "C:/Windows/Fonts/arial.ttf",
        ]
    )
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


FONT_TITLE = load_font(22, bold=True)
FONT_BOLD = load_font(13, bold=True)
FONT_BODY = load_font(13, bold=False)
FONT_SMALL = load_font(11, bold=False)
FONT_TINY = load_font(9, bold=False)


def render_hard_invoice(idx: int, spec: dict):
    """Render a degraded/edge-case invoice and return (Image, truth_dict)."""
    base_idx = ((idx - 1) % 20) + 1
    truth_path = V1_DIR / f"invoice_{base_idx:02d}.json"
    base_truth = json.loads(truth_path.read_text(encoding="utf-8"))

    currency = spec.get("currency", base_truth["currency"])
    vendor = base_truth["vendorName"]
    invoice_num = f"INV-2026-{idx:04d}"
    po_num = f"PO-{8800 + idx}"

    # Apply missing-date mutations if requested.
    missing_invoice_date = "missing_invoice_date" in spec["mutations"]
    missing_due_date = "missing_due_date" in spec["mutations"]
    invoice_date = None if missing_invoice_date else base_truth["invoiceDate"]
    due_date = None if missing_due_date else base_truth["dueDate"]

    # Build 2-3 line items matching the v1 subtotal scale.
    subtotal = int(base_truth["subtotal"])
    item_count = 2 if idx % 2 == 0 else 3
    items = []
    remaining = subtotal
    for j in range(item_count):
        desc, base_price = CATALOG[(idx + j) % len(CATALOG)]
        qty = ((idx + j) % 3) + 1
        if j == item_count - 1:
            line_total = max(remaining, base_price)
            unit_price = round(line_total / qty, 2)
        else:
            unit_price = base_price
            line_total = min(qty * unit_price, max(remaining - base_price, base_price))
            remaining -= line_total
        items.append((desc, qty, unit_price, line_total))

    actual_subtotal = sum(item[3] for item in items)
    tax = round(actual_subtotal * 0.18, 2)
    total = round(actual_subtotal + tax, 2)

    tiny_font = "tiny_font" in spec["mutations"]
    dual_tax = "dual_tax_lines" in spec["mutations"]

    f_title = load_font(15, bold=True) if tiny_font else FONT_TITLE
    f_bold = FONT_TINY if tiny_font else FONT_BOLD
    f_body = FONT_TINY if tiny_font else FONT_BODY
    f_small = FONT_TINY if tiny_font else FONT_SMALL

    img = Image.new("RGB", (900, 660), "#f1f5f9")
    draw = ImageDraw.Draw(img)
    draw.rectangle((24, 24, 876, 636), fill="white", outline="#cbd5e1", width=2)

    # Header banner.
    draw.rectangle((24, 24, 876, 98), fill="#0f172a")
    draw.text((48, 48), "TAX INVOICE", fill="white", font=f_title)
    draw.text((650, 54), invoice_num, fill="#e2e8f0", font=f_bold)

    # Metadata block.
    draw.text((48, 120), "FROM", fill="#64748b", font=f_small)
    draw.text((48, 140), vendor, fill="#0f172a", font=f_bold)
    draw.text((48, 162), f"PO Ref: {po_num}", fill="#475569", font=f_body)

    draw.text((360, 120), "BILL TO", fill="#64748b", font=f_small)
    draw.text((360, 140), "DocuDesk Operations Ltd", fill="#0f172a", font=f_bold)
    draw.text((360, 162), "Terms: Net 30", fill="#475569", font=f_body)

    inv_date_label = invoice_date or "N/A"
    due_date_label = due_date or "N/A"
    draw.text((650, 120), "DATES", fill="#64748b", font=f_small)
    draw.text((650, 140), f"Invoice: {inv_date_label}", fill="#0f172a", font=f_body)
    draw.text((650, 162), f"Due:     {due_date_label}", fill="#0f172a", font=f_body)

    # Line-items table.
    table_top = 205
    draw.rectangle((48, table_top, 852, table_top + 36), fill="#e2e8f0")
    draw.text((62, table_top + 10), "Description", fill="#0f172a", font=f_bold)
    draw.text((500, table_top + 10), "Qty", fill="#0f172a", font=f_bold)
    draw.text((590, table_top + 10), "Unit Price", fill="#0f172a", font=f_bold)
    draw.text((735, table_top + 10), "Line Total", fill="#0f172a", font=f_bold)

    y = table_top + 36
    for desc, qty, unit_price, line_total in items:
        row_bottom = y + 40
        draw.rectangle((48, y, 852, row_bottom), outline="#e2e8f0", width=1)
        draw.text((62, y + 12), desc, fill="#0f172a", font=f_body)
        draw.text((500, y + 12), str(qty), fill="#334155", font=f_body)
        draw.text((590, y + 12), f"{currency} {unit_price}", fill="#334155", font=f_body)
        draw.text((735, y + 12), f"{currency} {line_total}", fill="#0f172a", font=f_body)
        y = row_bottom

    # Footer notes + totals box.
    note_y = max(y + 32, 420)
    draw.text((48, note_y), "Notes", fill="#64748b", font=f_small)
    draw.text(
        (48, note_y + 22),
        "Please quote the invoice number on bank transfers.",
        fill="#475569",
        font=f_small,
    )

    box_top = note_y
    box_height = 152 if dual_tax else 126
    draw.rectangle((520, box_top, 852, box_top + box_height), fill="#f8fafc", outline="#cbd5e1", width=1)
    draw.text((540, box_top + 16), f"Subtotal:   {currency} {actual_subtotal}", fill="#0f172a", font=f_body)

    if dual_tax:
        half_tax = round(tax / 2, 2)
        draw.text((540, box_top + 42), f"CGST (9%):  {currency} {half_tax}", fill="#0f172a", font=f_body)
        draw.text((540, box_top + 68), f"SGST (9%):  {currency} {round(tax - half_tax, 2)}", fill="#0f172a", font=f_body)
        divider_y = box_top + 98
        total_y = box_top + 112
    else:
        draw.text((540, box_top + 46), f"Tax (18%):  {currency} {tax}", fill="#0f172a", font=f_body)
        divider_y = box_top + 76
        total_y = box_top + 90

    draw.line((540, divider_y, 832, divider_y), fill="#94a3b8", width=1)
    draw.text((540, total_y), f"Total:      {currency} {total}", fill="#0f172a", font=f_bold)

    # Apply geometric/optical degradations.
    if "blur" in spec["mutations"]:
        img = img.filter(ImageFilter.GaussianBlur(radius=spec.get("blur_radius", 1.8)))
    if "rotation" in spec["mutations"]:
        img = img.rotate(spec.get("angle", 3.5), expand=True, fillcolor="#f1f5f9")

    truth = {
        "vendorName": vendor,
        "invoiceNumber": invoice_num,
        "invoiceDate": invoice_date,
        "dueDate": due_date,
        "currency": currency,
        "subtotal": actual_subtotal,
        "tax": tax,
        "total": total,
    }
    return img, truth


HARD_SPECS = {
    21: {"difficulty": "medium", "mutations": ["rotation"], "angle": -2.5},
    22: {"difficulty": "medium", "mutations": ["blur"], "blur_radius": 1.4},
    23: {"difficulty": "medium", "mutations": ["alt_currency"], "currency": "AED"},
    24: {"difficulty": "medium", "mutations": ["rotation", "blur"], "angle": 3.0, "blur_radius": 1.2},
    25: {"difficulty": "medium", "mutations": ["alt_currency"], "currency": "JPY"},
    26: {"difficulty": "hard", "mutations": ["missing_due_date"]},
    27: {"difficulty": "hard", "mutations": ["missing_invoice_date"]},
    28: {"difficulty": "hard", "mutations": ["dual_tax_lines"], "currency": "INR"},
    29: {"difficulty": "hard", "mutations": ["tiny_font"]},
    30: {"difficulty": "hard", "mutations": ["dual_tax_lines", "blur"], "currency": "INR", "blur_radius": 1.5},
    31: {"difficulty": "medium", "mutations": ["rotation"], "angle": 4.0},
    32: {"difficulty": "medium", "mutations": ["blur", "alt_currency"], "currency": "AED", "blur_radius": 1.6},
    33: {"difficulty": "hard", "mutations": ["missing_due_date", "rotation"], "angle": -3.5},
    34: {"difficulty": "hard", "mutations": ["dual_tax_lines", "tiny_font"], "currency": "INR"},
    35: {"difficulty": "medium", "mutations": ["alt_currency"], "currency": "JPY"},
    36: {"difficulty": "hard", "mutations": ["missing_invoice_date", "blur"], "blur_radius": 1.8},
    37: {"difficulty": "hard", "mutations": ["tiny_font", "rotation"], "angle": 2.5},
    38: {"difficulty": "medium", "mutations": ["rotation", "alt_currency"], "angle": -4.0, "currency": "AED"},
    39: {"difficulty": "hard", "mutations": ["dual_tax_lines", "missing_due_date"], "currency": "INR"},
    40: {"difficulty": "hard", "mutations": ["blur", "tiny_font", "rotation"], "angle": 3.5, "blur_radius": 1.3},
}


def main():
    manifest = []

    # 1. Copy the 20 baseline v1 invoices as "easy".
    for i in range(1, 21):
        stem = f"invoice_{i:02d}"
        src_png = V1_DIR / f"{stem}.png"
        src_json = V1_DIR / f"{stem}.json"
        dst_png = OUT_DIR / f"{stem}.png"
        dst_json = OUT_DIR / f"{stem}.json"

        shutil.copy2(src_png, dst_png)
        shutil.copy2(src_json, dst_json)

        manifest.append(
            {
                "id": stem,
                "imagePath": str(dst_png).replace("\\", "/"),
                "truthPath": str(dst_json).replace("\\", "/"),
                "split": "sealed" if i in SEALED_IDS else "tuning",
                "difficulty": "easy",
                "mutations": [],
            }
        )

    # 2. Generate 20 harder invoices (21..40).
    for i in range(21, 41):
        stem = f"invoice_{i:02d}"
        spec = HARD_SPECS[i]
        img, truth = render_hard_invoice(i, spec)

        dst_png = OUT_DIR / f"{stem}.png"
        dst_json = OUT_DIR / f"{stem}.json"
        img.save(dst_png)
        dst_json.write_text(json.dumps(truth, indent=2), encoding="utf-8")

        manifest.append(
            {
                "id": stem,
                "imagePath": str(dst_png).replace("\\", "/"),
                "truthPath": str(dst_json).replace("\\", "/"),
                "split": "sealed" if i in SEALED_IDS else "tuning",
                "difficulty": spec["difficulty"],
                "mutations": spec["mutations"],
            }
        )

    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    tuning_count = sum(1 for row in manifest if row["split"] == "tuning")
    sealed_count = sum(1 for row in manifest if row["split"] == "sealed")
    print(f"Wrote {len(manifest)} invoices to {OUT_DIR} (tuning={tuning_count}, sealed={sealed_count})")


if __name__ == "__main__":
    main()