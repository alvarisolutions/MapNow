"""Measure the Wattlebend Design B PDF and optionally its companion ZIP.
Run with Python (assertions enabled), PyMuPDF and optional Pillow / NumPy.
The dimensions below come from the fictional source, not from the PDF scale text.
"""
from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import json
import re
import pymupdf

from check_sheets import MM, dimensions, layout_check

DEFAULT = Path("apps/site/public/example/Wattlebend-B.pdf")
REQUIRED = [
    ["28 Sheoak Rise", "Marri Park", "21.86 ha", "DP 64092",
     *[f"Lot {n}" for n in range(182, 186)]],
    ["Development footprint", "104 proposed lots", "2 parks", "10.10 ha", "Design B",
     "Public open space", "Road reserves", "The works boundary defines the area."],
    ["Wetlands and drainage", "Wattle Brook", "Mallee Drain", "Eastern swale", "Conservation",
     "Resource enhancement", "Multiple use", "No statutory buffer has been applied.",
     "C / WB 201", "RE / WB 202", "MU / WB 203"],
    ["Vegetation condition", "Survey S1", "Survey limit", "Outside survey", "Very good",
     "Completely degraded", "Degraded", *[f"T0{n}" for n in range(1, 9)],
     *[f"Q0{n}" for n in range(1, 7)]],
    ["Potential clearing", "Design B", "Survey S1", "Survey limit", "Outside survey",
     "1.41 ha", "0.497 ha", "0.916 ha", "10.10 ha", "Confirm clearing with an ecologist."],
]


def check_image(data, page, portrait, site):
    import numpy as np
    from PIL import Image

    with Image.open(BytesIO(data)) as im:
        assert im.size == ((2480, 3507) if portrait else (4961, 3508)), im.size
        assert all(abs(v - 300) < .1 for v in im.info["dpi"])
        rgb = im.convert("RGB")
        # Irregular boundary. Isolate the site colour in the main frame,
        # excluding the key and inset, and measure its footprint at 300 dpi.
        bottom, right = (1748, 2327) if portrait else (2988, 3921)
        a = np.asarray(rgb)[154:bottom, 154:right]
        r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
        if portrait:
            mask = (r > 130) & (r < 175) & (g < 68) & (b > 78) & (b < 121)
        else:
            mask = (r > 156) & (r < 202) & (g < 49) & (b > 49) & (b < 90)
        y, x = np.nonzero(mask)
        box = [round(float(np.ptp(axis)) / 300 * 25.4, 2) for axis in (x, y)]
        # Outermost edges include the stroke. The PDF path runs through its centre.
        assert all(abs(a - b) < 1.5 for a, b in zip(box, site)), (box, site)
        pix = page.get_pixmap(alpha=False)
        ref = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
        small = np.array(rgb.resize((pix.width, pix.height), Image.Resampling.LANCZOS))
        mean = np.abs(small.astype(float) - ref).mean()
        assert mean < 12, mean
        return dict(strokedSiteMm=box, meanChannelDifference=round(float(mean), 2))


def inspect(path, bundle=None, portrait=False):
    data = path.read_bytes()
    if bundle:
        assert bundle.read("maps.pdf") == data
        m = json.loads(bundle.read("manifest.json"))
        assert m["profile"] == "vector-draft-v3" and m["synthetic"] and m["design"] == "B"
        assert m["projectCode"] == "WB07"
        assert set(bundle.namelist()) == set(m["files"]) | {"manifest.json"}
        for name, digest in m["files"].items():
            assert sha256(bundle.read(name)).hexdigest() == digest
    result = dict(file=path.name, sha256=sha256(data).hexdigest(), sheets=[])
    doc = pymupdf.open(stream=data, filetype="pdf")
    assert len(doc) == 5
    if portrait:
        paper, width, scales = "A4", 210, (4500, 3500, 4500, 4000, 4000)
        site_colour, works_colour = (152, 48, 100), (111, 57, 14)
    else:
        paper, width, scales = "A3", 420, (2500, 2000, 2500, 2500, 2500)
        site_colour, works_colour = (179, 28, 70), (126, 57, 6)
    for i, page in enumerate(doc):
        code = f"F0{i+1}"
        figure = ("A" if portrait else "2.") + str(i+1)
        scale = scales[i]
        assert page.rotation == 0
        assert all(abs(n * MM - expected) < .01 for n, expected in zip(page.rect[2:], (width, 297)))
        text = " ".join(page.get_text().split())
        for phrase in REQUIRED[i] + [
            code, "FIGURE " + figure, "Sheoak Rise", "Tuart Way", "WB07", "Map key",
            "INTERNAL DRAFT", "Fictional AI aerial for orientation only", "Grid north",
            "EPSG:7850", f"1:{scale:,} at {paper}", "Print at 100%",
        ]:
            assert phrase in text, (code, phrase)
        assert not re.search(r"Example Road|Sample Avenue|\ufffd", text)
        fonts = page.get_fonts()
        assert len(fonts) >= 2 and all(doc.extract_font(f[0])[-1] for f in fonts)
        paths = page.get_drawings()
        site = dimensions(paths, site_colour, scale, 601.90, 421.85)
        layout = layout_check(page, paths, scale, portrait, redwood=False)
        assert layout["minimumTypePt"] >= 7.59
        record = dict(figure=code, number=figure, denominator=scale, paths=len(paths),
                      siteMm=site, embeddedFonts=len(fonts), layout=layout)
        if i in (1, 4) or (i == 2 and not portrait):
            record["worksMm"] = dimensions(paths, works_colour, scale, 460.852, 331.014)
        elif i == 2:
            assert "Development footprint" not in text
        if i == 1:
            labels = [int(n) for n in page.get_text().splitlines() if re.fullmatch(r"\d{3}", n)]
            assert sorted(labels) == ([] if portrait else [*range(101, 177), *range(191, 219)])
            record["lotLabels"] = len(labels)
        if bundle:
            assert m["sheetIndex"][i]["figure"] == figure and m["scales"][code] == scale
            png, = [n for n in bundle.namelist() if "_" + code + "_" in n and n.endswith(".png")]
            record["png"] = check_image(bundle.read(png), page, portrait, site)
        result["sheets"].append(record)
    return result


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--pdf", type=Path, default=DEFAULT)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--a4", action="store_true")
    args = parser.parse_args()
    if args.archive:
        with ZipFile(args.archive) as zipped:
            report = inspect(args.pdf, zipped, args.a4)
    else:
        report = inspect(args.pdf, portrait=args.a4)
    print(json.dumps(report, indent=2))
