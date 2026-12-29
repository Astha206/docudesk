import json  # Serialize ground-truth dictionaries into JSON files.
from pathlib import Path  # Cross-platform directory and file path handling.
from PIL import Image, ImageDraw, ImageFont  # Pillow helpers for rendering images.

OUT_DIR = Path("eval/synthetic_v1")
OUT_DIR.mkdir(parents=True, exist_ok=True)

CURRENCIES = ["INR", "USD", "EUR", "GBP"]
CATALOG = [
    ("Cloud Hosting Retainer", 1200),
    ("API Integration Hours", 500),
    ("Security Audit Package", 1500),
    ("Support SLA Add-on", 400),
]


def load_font(size: int, bold: bool = False):
    """Load a common system TrueType font if available, else fall back to Pillow default."""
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


for i in range(1, 21):
    currency = CURRENCIES[i % len(CURRENCIES)]
    vendor = f"Vendor {i} Pvt Ltd"
    bill_to = "DocuDesk Operations Ltd"
    invoice_num = f"INV-2026-{i:04d}"
    po_num = f"PO-{8800 + i}"
    invoice_date = f"2026-11-{(i % 28) + 1:02d}"
    due_date = f"2026-12-{(i % 28) + 1:02d}"

    # Build 2-3 line items so the table looks realistic and sums cleanly.
    item_count = 2 if i % 2 == 0 else 3
    items = []
    subtotal = 0
    for j in range(item_count):
        desc, base_price = CATALOG[(i + j) % len(CATALOG)]
        qty = ((i + j) % 3) + 1
        unit_price = base_price * (1 if i % 3 != 0 else 2)
        line_total = qty * unit_price
        subtotal += line_total
        items.append((desc, qty, unit_price, line_total))

    tax = round(subtotal * 0.18, 2)
    total = round(subtotal + tax, 2)

    # Canvas and outer card frame.
    img = Image.new("RGB", (900, 640), "#f1f5f9")
    draw = ImageDraw.Draw(img)
    draw.rectangle((24, 24, 876, 616), fill="white", outline="#cbd5e1", width=2)

    # Header banner.
    draw.rectangle((24, 24, 876, 98), fill="#0f172a")
    draw.text((48, 48), "TAX INVOICE", fill="white", font=FONT_TITLE)
    draw.text((650, 54), f"{invoice_num}", fill="#e2e8f0", font=FONT_BOLD)

    # Metadata block (From / To / Dates).
    draw.text((48, 120), "FROM", fill="#64748b", font=FONT_SMALL)
    draw.text((48, 140), vendor, fill="#0f172a", font=FONT_BOLD)
    draw.text((48, 162), f"PO Ref: {po_num}", fill="#475569", font=FONT_BODY)

    draw.text((360, 120), "BILL TO", fill="#64748b", font=FONT_SMALL)
    draw.text((360, 140), bill_to, fill="#0f172a", font=FONT_BOLD)
    draw.text((360, 162), "Terms: Net 30", fill="#475569", font=FONT_BODY)

    draw.text((650, 120), "DATES", fill="#64748b", font=FONT_SMALL)
    draw.text((650, 140), f"Invoice: {invoice_date}", fill="#0f172a", font=FONT_BODY)
    draw.text((650, 162), f"Due:     {due_date}", fill="#0f172a", font=FONT_BODY)

    # Items table header.
    table_top = 205
    draw.rectangle((48, table_top, 852, table_top + 36), fill="#e2e8f0")
    draw.text((62, table_top + 10), "Description", fill="#0f172a", font=FONT_BOLD)
    draw.text((500, table_top + 10), "Qty", fill="#0f172a", font=FONT_BOLD)
    draw.text((590, table_top + 10), "Unit Price", fill="#0f172a", font=FONT_BOLD)
    draw.text((735, table_top + 10), "Line Total", fill="#0f172a", font=FONT_BOLD)

    # Items table rows.
    y = table_top + 36
    for desc, qty, unit_price, line_total in items:
        row_bottom = y + 40
        draw.rectangle((48, y, 852, row_bottom), outline="#e2e8f0", width=1)
        draw.text((62, y + 12), desc, fill="#0f172a", font=FONT_BODY)
        draw.text((500, y + 12), str(qty), fill="#334155", font=FONT_BODY)
        draw.text((590, y + 12), f"{currency} {unit_price}", fill="#334155", font=FONT_BODY)
        draw.text((735, y + 12), f"{currency} {line_total}", fill="#0f172a", font=FONT_BODY)
        y = row_bottom

    # Footer note + totals box.
    note_y = max(y + 32, 420)
    draw.text((48, note_y), "Notes", fill="#64748b", font=FONT_SMALL)
    draw.text(
        (48, note_y + 22),
        "Please quote the invoice number on bank transfers.",
        fill="#475569",
        font=FONT_SMALL,
    )

    box_top = note_y
    draw.rectangle((540, box_top, 852, box_top + 126), fill="#f8fafc", outline="#cbd5e1", width=1)
    draw.text((560, box_top + 16), f"Subtotal:   {currency} {subtotal}", fill="#0f172a", font=FONT_BODY)
    draw.text((560, box_top + 46), f"Tax (18%):  {currency} {tax}", fill="#0f172a", font=FONT_BODY)
    draw.line((560, box_top + 76, 832, box_top + 76), fill="#94a3b8", width=1)
    draw.text((560, box_top + 90), f"Total:      {currency} {total}", fill="#0f172a", font=FONT_BOLD)

    img.save(OUT_DIR / f"invoice_{i:02d}.png")

    truth = {
        "vendorName": vendor,
        "invoiceNumber": invoice_num,
        "invoiceDate": invoice_date,
        "dueDate": due_date,
        "currency": currency,
        "subtotal": subtotal,
        "tax": tax,
        "total": total,
    }
    (OUT_DIR / f"invoice_{i:02d}.json").write_text(
        json.dumps(truth, indent=2), encoding="utf-8"
    )