import json  # Serialize ground-truth dictionaries into JSON files.
from pathlib import Path  # Cross-platform directory and file path handling.
from PIL import Image, ImageDraw  # Pillow helpers for creating images and drawing text.

# Output folder for generated invoice PNGs and ground-truth JSON files.
OUT_DIR = Path("eval/synthetic_v1")
OUT_DIR.mkdir(parents=True, exist_ok=True)  # Create folder (and parents) if missing.

# Rotate across allowed invoice currency codes.
CURRENCIES = ["INR", "USD", "EUR", "GBP"]

for i in range(1, 21):
    # Deterministic invoice math so image text and JSON ground truth always match.
    currency = CURRENCIES[i % len(CURRENCIES)]
    qty = (i % 4) + 1
    unit_price = 500 * ((i % 3) + 1)
    subtotal = qty * unit_price
    tax = round(subtotal * 0.18, 2)
    total = round(subtotal + tax, 2)

    # Zero-padded IDs and safe day numbers (01-28) for consistent dates.
    invoice_num = f"INV-2026-{i:04d}"
    vendor = f"Vendor {i} Pvt Ltd"
    invoice_date = f"2026-11-{(i % 28) + 1:02d}"
    due_date = f"2026-12-{(i % 28) + 1:02d}"

    # Render invoice text onto an 800x500 white canvas.
    img = Image.new("RGB", (800, 500), "white")
    draw = ImageDraw.Draw(img)
    lines = [
        "INVOICE",
        f"Vendor: {vendor}",
        f"Invoice #: {invoice_num}",
        f"Date: {invoice_date}   Due: {due_date}",
        f"Item: Service A | Qty: {qty} | Unit: {unit_price} | Line: {subtotal}",
        f"Subtotal: {currency} {subtotal}",
        f"Tax: {currency} {tax}",
        f"Total: {currency} {total}",
    ]

    y = 40
    for line in lines:
        draw.text((40, y), line, fill="black")
        y += 45  # Step down vertically so lines do not overlap.

    img.save(OUT_DIR / f"invoice_{i:02d}.png")

    # Save matching ground-truth JSON using the project's camelCase schema keys.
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