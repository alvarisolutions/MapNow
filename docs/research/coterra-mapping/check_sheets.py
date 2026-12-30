"""Check the A3 training PDF or its A4 portrait edition, optionally against its PNGs.
Run locally with PyMuPDF. Optional PNG comparison also requires Pillow and NumPy.
No publisher images, internet requests or credentials. See sheet-quality.md.
"""
from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
from itertools import combinations
from pathlib import Path
from zipfile import ZipFile
import json
import math
import re
import pymupdf

DEFAULT = Path("apps/site/public/example/Redwood-Road-B.pdf")
MM = 25.4 / 72
SITE = (190, 40, 56)
WORK = (166, 75, 4)
REQUIRED = [
    ["Lot 1", "Marri Park", "T100", "7.92 ha", "Sheet 001"],
    ["Development footprint", "Illustrative lot layout", "2.40 ha", "Design B", "Sheet 002"],
    ["Wetlands and drainage", "Conservation", "Resource enhancement", "Multiple use"],
    ["Vegetation condition", "Survey S1", "Survey limit", "Outside survey", "Good", "Degraded"],
    ["Potential clearing", "Design B", "Survey S1", "Survey limit", "Outside survey", "1.29 ha", "0.57 ha", "0.72 ha"],
]


def dimensions(paths, colour, scale, width, height):
    # Measure actual native PDF paths, independently of the map scale text.
    candidates = [
        r["rect"] for r in paths
        if r.get("color") and tuple(round(255 * c) for c in r["color"]) == colour
    ]
    assert candidates, colour
    box = max(candidates, key=lambda v: v.get_area())
    measured = [box.width * MM, box.height * MM]
    for n, m in zip(measured, (width, height)):
        assert math.isclose(n, 1000 * m / scale, abs_tol=.03), (measured, width, height)
    return [round(n, 3) for n in measured]


def png_check(data, pdf, scale, portrait=False):
    from PIL import Image
    import numpy as np

    with Image.open(BytesIO(data)) as im:
        assert im.size == ((2480, 3507) if portrait else (4961, 3508)), im.size
        assert all(abs(v - 300) < .1 for v in im.info["dpi"])
        # Locate the longest red edges on the raster without using PDF coordinates.
        rgb = im.convert("RGB")
        # The map key is to the right on A3 and below the map on A4.
        bottom, right = (1748, 2327) if portrait else (2988, 3921)
        a = np.asarray(rgb)[154:bottom, 154:right]
        red = ((a[:, :, 0] > 175) & (a[:, :, 0] < 212) &
               (a[:, :, 1] < 59) & (a[:, :, 2] > 32) & (a[:, :, 2] < 84))
        extents = []
        for axis, actual in [(0, 360), (1, 220)]:
            totals = red.sum(axis=axis)
            # The dashed survey boundary coincides with part of the site
            # on F04 and F05. Measure the red intervals between the dashes.
            inside = np.flatnonzero(totals > .085 * totals.max())
            chunks = np.split(inside, np.flatnonzero(np.diff(inside) > 1) + 1)
            mm = (chunks[-1].mean() - chunks[0].mean()) / 300 * 25.4
            assert abs(mm - actual * 1000 / scale) < .25, (axis, mm)
            extents.append(round(mm, 2))
        # A low-resolution whole-sheet comparison catches missing plates, offset
        # layers and missing text. Anti-aliasing and raster quantisation differ.
        pix = pdf.get_pixmap(matrix=pymupdf.Matrix(1, 1), alpha=False)
        ref = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
        small = np.array(rgb.resize((pix.width, pix.height), Image.Resampling.LANCZOS))
        delta = np.abs(small.astype(float) - ref)
        assert delta.mean() < 12, delta.mean()
        return dict(siteMm=extents, meanChannelDifference=round(float(delta.mean()), 2))


def layout_check(page, paths, scale, portrait, *, redwood=True):
    # Measure the objects that actually made it into the PDF. A label whose
    # characters are present in extracted text may still be misplaced.
    spans = [
        (span["text"], pymupdf.Rect(span["bbox"]), span["size"], line["dir"])
        for block in page.get_text("dict", flags=0)["blocks"]
        for line in block.get("lines", [])
        for span in line["spans"] if span["text"].strip()
    ]
    margin = min(
        min(r.x0, r.y0, page.rect.width - r.x1, page.rect.height - r.y1) * MM
        for _, r, _, _ in spans
    )
    assert margin >= 7, margin
    for (a, ra, *_), (b, rb, *_) in combinations(spans, 2):
        assert (ra & rb).is_empty, ("Text collision", a, b)
    minimum_pt = min(s for _, _, s, _ in spans)
    assert minimum_pt >= 7.59

    def line_colour(path):
        return tuple(round(c * 255) for c in path.get("color") or ())

    def longest(colour):
        return max((p["rect"] for p in paths if line_colour(p) == colour), key=lambda r: r.get_area())

    main_streets = {}
    if redwood:
        site = longest(SITE)
        roads = [p["rect"] for p in paths if line_colour(p) == (89, 100, 103)]
        # The original MN00 GeoPackage has an east edge at 390330 E, south
        # edge at 6459970 N and centrelines at 390344 E and 6459961 N.
        for street, axis, offset, direction in [
            ("Redwood Road", 1, 9, (1, 0)), ("Smith Street", 0, 14, (0, -1))
        ]:
            road = max(roads, key=lambda r: r[3-axis] - r[1-axis])
            assert abs(road[axis + 2] - road[axis]) < .01
            ground = (road[axis] - site[axis + 2]) * MM * scale / 1000
            assert math.isclose(ground, offset, abs_tol=.01), (street, ground)
            # Locate the primary road label, ignoring the separate street index.
            label, = [s for s in spans if s[0] == street and
                      abs((s[1][axis] + s[1][axis+2]) / 2 - road[axis]) * MM < .25]
            _, rect, size, rotation = label
            assert rotation == direction and size >= (8.27 if portrait else 10.2)
            assert (rect & site).is_empty
            assert road[1-axis] <= rect[1-axis] < rect[3-axis] <= road[3-axis]
            main_streets[street] = dict(distanceFromSiteM=round(ground, 2), pointSize=round(size, 2))
    else:
        # WB07 has bent frontages, with a main label for Sheoak Rise
        # and a separate street index for roads outside the frame.
        for street in ("Sheoak Rise", "Tuart Way"):
            sizes = [size for t, _, size, _ in spans if t == street]
            assert sizes and max(sizes) >= (11.9 if street == "Sheoak Rise" else 7.59)
            main_streets[street] = dict(pointSize=round(max(sizes), 2))

    # Derive distance from the actual labels at the ends, rather than the
    # denominator in the title block. Check every intermediate division.
    zero, = [r for word, r, *_ in spans if word == "0"]
    last, = [(word, r) for word, r, *_ in spans if re.fullmatch(r"\d+ m", word)]
    distance = int(last[0].split()[0])
    bars = sorted((p for p in paths if p["rect"].width * MM > 1 and abs(p["rect"].height * MM - 1.72) < .01),
                  key=lambda p: p["rect"].x0)
    assert len(bars) in ((3, 4) if redwood else (2, 3, 4))
    left, right = bars[0]["rect"].x0, bars[-1]["rect"].x1
    width = (right - left) * MM
    assert math.isclose(width, distance * 1000 / scale, abs_tol=.01)
    assert abs((zero.x0 + zero.x1) / 2 - left) * MM < .1
    assert abs((last[1].x0 + last[1].x1) / 2 - right) * MM < .1
    for i, p in enumerate(bars):
        r = p["rect"]
        assert abs(r.y0 - bars[0]["rect"].y0) < .01
        assert abs((r.x0 - left) * MM - i * width / len(bars)) < .01
        assert abs(r.width * MM - width / len(bars)) < .01
        assert (min(p["fill"]) > .9) == bool(i % 2)
        if i:
            number = str(distance * i // len(bars))
            assert any(text == number and abs((box.x0+box.x1)/2-r.x0)*MM < .1
                       and abs(box.y0-zero.y0)*MM < .1 for text, box, *_ in spans)

    north, = [r for word, r, *_ in spans if word == "N"]
    arrow, = [p for p in paths if line_colour(p) == (17, 45, 48) and
              abs(p["rect"].width * MM - 8.28) < .01 and p["rect"].height * MM > 11]
    tip = arrow["items"][0][1]
    assert north.y1 < tip.y and abs(tip.y - arrow["rect"].y0) < .01
    assert abs((north.x0 + north.x1) / 2 - tip.x) * MM < .1
    return dict(textSpans=len(spans), minimumTypePt=round(minimum_pt, 2),
                textMarginMm=round(margin, 2), streets=main_streets,
                barDistanceM=distance, barWidthMm=round(width, 3))


def inspect(path, bundle=None, portrait=False):
    data = path.read_bytes()
    if bundle:
        assert bundle.read("maps.pdf") == data, "Specify the exact Design B archive"
    result = dict(file=path.name, sha256=sha256(data).hexdigest(), sheets=[])
    doc = pymupdf.open(stream=data, filetype="pdf")
    assert len(doc) == 5
    paper, width, overview, detail = ("A4", 210, 3000, 2500) if portrait else ("A3", 420, 2000, 1500)
    for i, page in enumerate(doc):
        code = f"F0{i+1}"
        scale = overview if not i else detail
        for n, expected in zip(page.rect[2:], (width, 297)):
            assert abs(n * MM - expected) < .01
        assert page.rotation == 0
        text = " ".join(page.get_text().split())
        for phrase in REQUIRED[i] + [
            code, "Redwood Road", "Smith Street", "MN00",
            "INTERNAL DRAFT", "Map key", "Fictional AI aerial for orientation only",
            "Grid north", "Source 24 Dec 2026", "EPSG:7850", f"1:{scale:,} at {paper}", "Print at 100%",
        ]:
            assert phrase in text, (code, phrase)
        assert not re.search(r"Example Road|Sample Avenue|\ufffd", text)
        fonts = page.get_fonts()
        assert len(fonts) >= 2
        assert all(doc.extract_font(f[0])[-1] for f in fonts)
        paths = page.get_drawings()
        record = dict(figure=code, denominator=scale, words=len(page.get_text("words")),
                      paths=len(paths), images=len(page.get_images()), embeddedFonts=len(fonts),
                      siteMm=dimensions(paths, SITE, scale, 360, 220))
        record["layout"] = layout_check(page, paths, scale, portrait)
        if i in (1, 4):
            record["worksMm"] = dimensions(paths, WORK, scale, 240, 100)
        if bundle:
            png, = [n for n in bundle.namelist() if "_"+code+"_" in n and n.endswith(".png")]
            record["png"] = png_check(bundle.read(png), page, scale, portrait)
        result["sheets"].append(record)
    return result


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--pdf", type=Path, default=DEFAULT)
    parser.add_argument("--archive", type=Path, help="Matching local, fictional Design B ZIP")
    parser.add_argument("--a4", action="store_true", help="Check a portrait A4 edition supplied with --pdf")
    args = parser.parse_args()
    if args.archive:
        with ZipFile(args.archive) as zipped:
            report = inspect(args.pdf, zipped, args.a4)
    else:
        report = inspect(args.pdf, portrait=args.a4)
    print(json.dumps(report, indent=2))
