"""Checks that flag boxes land on the right spot of the drawing.

Renders the page of each flag location with PyMuPDF, draws the bbox with the same maths
as the app (src/lib/bbox.ts: top-left origin, scale = rendered width px / page width pt),
and saves a full page PNG and a close-up PNG for a person to look at.

Usage:
  python3 scripts/box_check.py RESULT_JSON PDF_FOLDER OUT_FOLDER FLAG_ID [FLAG_ID ...]

PDF_FOLDER holds the drawing PDFs, found by the file names in the result's documents list.
Needs: pip install pymupdf pillow
"""
import json
import os
import sys

import pymupdf
from PIL import Image, ImageDraw

COLORS = {"high": (211, 47, 47), "medium": (239, 108, 0), "low": (117, 117, 117)}
RENDER_WIDTH_PX = 5000


def bbox_to_px(bbox, page_width_pts, rendered_width_px):
    """Same maths as bboxToCss in src/lib/bbox.ts."""
    scale = rendered_width_px / page_width_pts
    x0, x1 = sorted((bbox[0], bbox[2]))
    y0, y1 = sorted((bbox[1], bbox[3]))
    return (x0 * scale, y0 * scale, x1 * scale, y1 * scale)


def main():
    if len(sys.argv) < 5:
        print(__doc__)
        sys.exit(1)
    result_path, pdf_dir, out_dir, *flag_ids = sys.argv[1:]
    os.makedirs(out_dir, exist_ok=True)
    result = json.load(open(result_path))
    docs = {d["id"]: os.path.join(pdf_dir, os.path.basename(d["file"])) for d in result["documents"]}
    flags = {f["id"]: f for f in result["flags"]}
    for fid in flag_ids:
        flag = flags.get(fid)
        if not flag:
            print(f"{fid}: not in the result file")
            continue
        for i, loc in enumerate(flag.get("locations", [])):
            if "bbox" not in loc:
                continue
            path = docs.get(loc["document_id"])
            if not path or not os.path.exists(path):
                print(f"{fid} location {i + 1}: drawing file not found ({path})")
                continue
            doc = pymupdf.open(path)
            page = doc[loc["page"] - 1]
            pix = page.get_pixmap(matrix=pymupdf.Matrix(RENDER_WIDTH_PX / page.rect.width, RENDER_WIDTH_PX / page.rect.width))
            img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            x0, y0, x1, y1 = bbox_to_px(loc["bbox"], page.rect.width, img.width)
            draw = ImageDraw.Draw(img)
            color = COLORS[flag["severity"]]
            draw.rectangle((x0, y0, x1, y1), outline=color, width=6)
            draw.rectangle((x0 - 3, y0 - 34, x0 + 60, y0 - 3), fill=color)
            draw.text((x0 + 4, y0 - 32), str(flag["number"]), fill=(255, 255, 255), font_size=26)
            # Text that PyMuPDF finds inside the box, as a second check.
            words = page.get_textbox(pymupdf.Rect(loc["bbox"])).strip().replace("\n", " ")
            base = f"{fid}_loc{i + 1}_p{loc['page']}"
            full = img.copy()
            full.thumbnail((2400, 2400))
            full.save(os.path.join(out_dir, f"{base}_page.png"))
            pad = 300
            crop = img.crop((max(0, x0 - pad), max(0, y0 - pad), min(img.width, x1 + pad), min(img.height, y1 + pad)))
            crop.save(os.path.join(out_dir, f"{base}_closeup.png"))
            print(
                f"{fid} (flag {flag['number']}) location {i + 1}: page {loc['page']} sheet {loc.get('sheet_number', '')} "
                f"label '{loc.get('label', '')}' bbox {loc['bbox']} text in box: '{words}' -> {base}_closeup.png"
            )


if __name__ == "__main__":
    main()
