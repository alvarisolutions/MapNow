"""Compare four complete synthetic proof directories without publishing any assets.

Run from the project root with PyMuPDF, Pillow and NumPy, with assertions on.
Use --check to compare to the recorded evidence for the original four runs.
New runs carry new run IDs. Inspect their own record before replacing a baseline.
"""
from argparse import ArgumentParser
from hashlib import sha256
from itertools import combinations
from pathlib import Path
from zipfile import ZipFile
import json
import pymupdf as fitz
import check_sheets
import check_wattlebend

MODES = ("desktop-landscape", "desktop-portrait", "hosted-landscape", "hosted-portrait")
PROOFS = {"MN00": check_sheets, "WB07": check_wattlebend}
EVIDENCE = Path("docs/evidence/map-quality.json")


def check_layout(pdf):
    with fitz.open(pdf) as doc:
        for page in doc:
            spans = [fitz.Rect(s["bbox"]) for block in page.get_text("dict", flags=0)["blocks"]
                     for line in block["lines"] for s in line["spans"] if s["text"].strip()]
            assert spans, (pdf, page.number)
            assert all((a & b).is_empty for a, b in combinations(spans, 2)), (pdf, page.number)
        return len(doc)


def measurements(value):
    sheets = value["sheets"]
    layouts = [sheet["layout"] for sheet in sheets]
    return dict(
        smallestPt=min(row["minimumTypePt"] for row in layouts),
        minTextMarginMm=min(row["textMarginMm"] for row in layouts),
        textBoxes=sum(row["textSpans"] for row in layouts),
        siteMm=[row["siteMm"] for row in sheets],
        pngMm=[row["png"].get("siteMm", row["png"].get("strokedSiteMm")) for row in sheets],
        barsMm=[row["barWidthMm"] for row in layouts],
        paths=[row["paths"] for row in sheets],
    )


def audit(mode, path):
    report = json.loads((path / "checks.json").read_text(encoding="utf8"))
    assert report["synthetic"] is True and report["mode"] == mode
    assert report["profile"] == "vector-draft-v3"
    required = {code + "-" + revision for code in PROOFS for revision in "ABC"}
    if mode == MODES[0]:
        required.update(("WG02-A", "EX04-A", "TV05-A", "TV05-B"))
    proofs, checks = {}, {}
    for row in report["sets"]:
        case, rev = row["id"], row["revision"]
        key = case + "-" + rev
        required.remove(key)
        pdf, archive = path / (key + ".pdf"), path / (key + ".zip")
        assert sha256(pdf.read_bytes()).hexdigest() == row["pdf"]
        assert sha256(archive.read_bytes()).hexdigest() == row["zip"]
        assert row["bytes"] == archive.stat().st_size
        assert check_layout(pdf) == row["ready"] == (4 if rev == "C" else 5)
        assert row["held"] == ({"F05": "HOLD_SURVEY_GAP"} if rev == "C" else {})
        assert (row["overlap"] is None) == (rev == "C")
        if mode.startswith("hosted"):
            assert row["bytes"] <= 4_200_000
        with ZipFile(archive) as z:
            manifest = json.loads(z.read("manifest.json"))
            assert z.read("maps.pdf") == pdf.read_bytes()
            assert manifest["synthetic"] and manifest["runId"] == row["run"]
            assert manifest["projectCode"] == case and manifest["design"] == rev
            assert manifest["omissions"] == row["held"] and manifest["scales"] == row["scales"]
            assert manifest["profile"] == report["profile"]
            assert len(z.namelist()) == row["files"] == len(manifest["files"]) + 1
            for name, digest in manifest["files"].items():
                assert sha256(z.read(name)).hexdigest() == digest, (key, name)
            if case in PROOFS and rev == "B":
                value = PROOFS[case].inspect(pdf, z, mode.endswith("-portrait"))
                assert value["sha256"] == row["pdf"]
                checks[key] = measurements(value)
        proofs[key] = {k: v for k, v in row.items()
                       if k not in ("id", "revision", "run", "matches", "source")}
    assert not required
    print(mode, len(proofs), "sets verified", flush=True)
    return dict(sheets=sum(v["ready"] for v in proofs.values()), observations=checks, proofs=proofs)


def compare(roots):
    paired = 0
    for paper in ("landscape", "portrait"):
        for case in PROOFS:
            for rev in "ABC":
                name = f"{case}-{rev}.pdf"
                with (fitz.open(roots["desktop-" + paper] / name) as desktop,
                      fitz.open(roots["hosted-" + paper] / name) as invited):
                    for a, b in zip(desktop, invited, strict=True):
                        assert a.rect == b.rect
                        assert a.get_text("words") == b.get_text("words"), (name, a.number)
                        assert a.get_drawings() == b.get_drawings(), (name, a.number)
                        assert a.get_pixmap(dpi=144).samples == b.get_pixmap(dpi=144).samples, (name, a.number)
                        paired += 1
    assert paired == 56
    return paired


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions must be enabled")
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("folders", nargs=4, type=Path,
                        help="desktop A3, desktop A4, hosted A3 and hosted A4, in order")
    output = parser.add_mutually_exclusive_group(required=True)
    output.add_argument("--check", action="store_true")
    output.add_argument("--record", type=Path, help="Create a new local measurement record")
    args = parser.parse_args()
    dirs = dict(zip(MODES, args.folders, strict=True))
    runs = {k: audit(k, v) for k, v in dirs.items()}
    stamp = json.loads((dirs[MODES[0]] / "checks.json").read_text(encoding="utf8"))["started"][:10]
    result = dict(date=stamp, profile="vector-draft-v3",
                  scope="Automated rehearsal on fictional data. No real projects, independent reviewer, paper test or commercial result.",
                  desktopHostedIdenticalAt144Dpi=compare(dirs), modes=runs)
    if args.check:
        assert result == json.loads(EVIDENCE.read_text(encoding="utf8")), "Release measurement mismatch"
    else:
        with args.record.open("x", encoding="utf8", newline="\n") as f:
            json.dump(result, f, indent=2, ensure_ascii=False)
            f.write("\n")
    print(sum(r["sheets"] for r in runs.values()), "sheets passed, including 56 matching pairs")
