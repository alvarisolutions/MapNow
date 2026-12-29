"""Prepare and independently reopen a restricted fictional consultant handover.

Only the fixed MN00 release inventory can enter this exercise. No interface to
a live project, upload, unrestricted GIS export or approval is provided here.
Run 'build' then 'check' in separate PyQGIS processes with clean settings.
"""
from __future__ import annotations

import argparse
from math import isclose
import json
import os
from pathlib import Path
import re
import tempfile
import zipfile

os.environ["QT_QPA_PLATFORM"] = "offscreen"
os.environ["PROJ_NETWORK"] = "OFF"
os.environ["GDAL_DISABLE_READDIR_ON_OPEN"] = "EMPTY_DIR"
from osgeo import ogr, osr
from qgis.core import (
    Qgis, QgsApplication, QgsCoordinateReferenceSystem, QgsFillSymbol, QgsGeometry,
    QgsMapRendererParallelJob, QgsMapSettings, QgsProject, QgsReferencedRectangle,
    QgsSingleSymbolRenderer, QgsVectorLayer,
)
from qgis.PyQt.QtCore import QSize
from qgis.PyQt.QtGui import QColor
from verify_example import digest, fixture, root, records, union, verify

ARCHIVE = "MapNow-Redwood-Road-GIS.zip"
WORK = "Redwood-Road-B-DRAFT.qgs"
DATA = "Redwood-Road-B.gpkg"
FILES = (WORK, DATA, "README.txt", "source.json", "SHA256SUMS.txt")
HASH = "bc9ed23dc1c112cbeb74cd05ffe88bf90d5d09f80f5c4f5101084b071231d0bc"
TARGET = root / "output/internal" / ARCHIVE
TEMP = root / "tmp"
GRID = "EPSG:7850"
LAYERS = {
    "works_b": ("01   Works B   /   current", "#12533e", "no", "solid", "0.85", 24000),
    "works_a": ("02   Works A   /   previous", "#905522", "no", "dash", "0.6", 24000),
    "overlap_b": ("03   Native overlap B   /   clipped", "#19724a", "b_diagonal", "solid", "0.4", 12900),
    "study_site": ("04   Redwood Road   /   site", "#566d62", "solid", "dash", "0.5", 79200),
}
README = """MAPNOW    /    SPECIALIST TRAINING    /    REDWOOD ROAD
Internal draft   ·   Design B   ·   Survey S1   ·   Fictional data only

Extract all files to one folder. Open Redwood-Road-B-DRAFT.qgs in QGIS.
Keep the GeoPackage beside it. The project uses relative paths. No online
basemap, supplier login, plugin or remote database is required. Work on a
copy if editing. Changes do not update the original MapNow run.

The green outline is revision B. The dashed brown outline is revision A.
The green hatching shows the mapped native overlap within B. Toggle each
outline to compare them. The outside dashed boundary is the example site.

CHECK THE RESULT
The grid is GDA2020 / MGA zone 50 (EPSG 7850). Coordinates are in metres.
Use a planar calculation such as area($geometry) on a working copy. Each
design measures 24,000 square metres and they share 21,000 square metres.
B moves 30 metres east. Its mapped native overlap is 12,900 square metres,
an increase of 2,400 square metres. The source manifest identifies the
five-page revision B PDF by SHA-256. Compare F02 and F05 with that PDF.

WHAT HAS BEEN WITHHELD
This exercise treats the raw vegetation survey as restricted. Only the
dissolved intersection inside B is included. Raw vegetation, survey limits,
condition attributes, imagery, roads, provider details, reports and account
data are excluded. No other package or file is needed to open this example.

The clipped result cannot establish conditions outside B. Do not use it to
calculate a later revision or recreate a survey. A mapped overlap is not a
clearing approval or ecological assessment. The example grants no permission
to share or process a real source. Refer actual projects to the data owner,
cartographer and environmental reviewer.
"""

def require(condition, message):
    if not condition:
        raise ValueError(message)


def source_geometries(record):
    require(digest(fixture) == HASH, "Unexpected fixture")
    verify(record)
    site = union(records("site"))
    a = union(records("works_a")).intersection(site)
    b = union(records("works_b")).intersection(site)
    native = union([f for f in records("vegetation") if f["is_native"] == 1])
    return {"study_site": site, "works_a": a, "works_b": b, "overlap_b": native.intersection(b)}


def geopackage(path, shapes):
    ogr.UseExceptions()
    db = ogr.GetDriverByName("GPKG").CreateDataSource(str(path))
    crs = osr.SpatialReference()
    crs.ImportFromEPSG(7850)
    for name, geometry in shapes.items():
        require(name in LAYERS, "Unlisted layer")
        require(geometry.isGeosValid() and not geometry.isEmpty(), "Invalid exercise shape")
        area = LAYERS[name][5]
        require(isclose(geometry.area(), area, abs_tol=1e-6), "Area mismatch")
        layer = db.CreateLayer(name, crs, ogr.wkbMultiPolygon)
        layer.CreateField(ogr.FieldDefn("area_m2", ogr.OFTInteger))
        layer.CreateField(ogr.FieldDefn("scope", ogr.OFTString))
        feature = ogr.Feature(layer.GetLayerDefn())
        feature.SetGeometry(ogr.ForceToMultiPolygon(ogr.CreateGeometryFromWkb(bytes(geometry.asWkb()))))
        feature.SetField("area_m2", area)
        feature.SetField("scope", "SYNTHETIC DRAFT")
        require(layer.CreateFeature(feature) == ogr.OGRERR_NONE, "GeoPackage write error")
        feature, layer = None, None
    db = None


def style(name):
    _, color, brush, line, width, _ = LAYERS[name]
    return QgsSingleSymbolRenderer(QgsFillSymbol.createSimple({
        "color": "#eff3e7" if name == "study_site" else color, "style": brush,
        "outline_color": color, "outline_width": width, "outline_style": line,
    }))


def project_file(folder):
    project = QgsProject.instance()
    crs = QgsCoordinateReferenceSystem(GRID)
    destination = folder / WORK
    project.setCrs(crs)
    project.setTitle("MapNow   /   Redwood Road B   /   FICTIONAL INTERNAL DRAFT")
    project.setFileName(str(destination))
    project.setFilePathStorage(Qgis.FilePathType.Relative)
    for name in reversed(list(LAYERS)):
        layer = QgsVectorLayer(f"{folder / DATA}|layername={name}", LAYERS[name][0], "ogr")
        require(layer.isValid(), "Handover layer could not open")
        layer.setRenderer(style(name))
        project.addMapLayer(layer)
        if name == "study_site":
            extent = layer.extent()
            extent.scale(1.22)
            project.viewSettings().setDefaultViewExtent(QgsReferencedRectangle(extent, crs))
    require(project.write(), "Could not save the QGIS project")
    project.clear()
    # QGIS adds desktop account and application metadata which never
    # belong in a delivery package. Do not touch geometry or source links.
    xml = destination.read_text("utf8")
    xml = re.sub(r' (?:saveUser|saveUserFull)="[^"]*"', '', xml)
    xml = re.sub(r'<author>[^<]*</author>', '<author>Catalise</author>', xml)
    xml = re.sub(r'<lastSaveUser>[^<]*</lastSaveUser>', '<lastSaveUser/>', xml)
    xml = re.sub(r'<lastSaveUserFull>[^<]*</lastSaveUserFull>', '<lastSaveUserFull/>', xml)
    check_sources(xml)
    destination.write_text(xml, "utf8")


def check_sources(xml):
    import xml.etree.ElementTree as ET
    project = ET.fromstring(xml)
    expected = {"./" + DATA + "|layername=" + name for name in LAYERS}
    sources = [n.text for n in project.findall("./projectlayers/maplayer/datasource")]
    require(len(sources) == len(expected) and set(sources) == expected,
            "Layer source must be a relative reference to one of the four permitted layers")
    private = [os.environ.get("USERNAME"), str(root), str(Path.home())]
    require(not any(p and len(p) > 3 and p.lower() in xml.lower() for p in private), "Private desktop metadata")
    require(not re.search(r"(?i)(?:(?<![a-z])[a-z]:[/\\]|sb_secret_|sb_publishable_|@example|supabase[.]co|authcfg=|password=|[.]gpkg\|layername=(?:roads|vegetation|survey_extent))", xml), "Unapproved content")


def build(record):
    shapes = source_geometries(record)
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="gis-package-", dir=TEMP) as tmp:
        folder = Path(tmp)
        geopackage(folder / DATA, shapes)
        project_file(folder)
        (folder / "README.txt").write_text(README, "utf8")
        profile = json.loads((root / "docs/evidence/mn00-qgis.json").read_text("utf8"))
        manifest = {
            "scope": "Synthetic MN00 design B and comparison A only",
            "draft": True, "approvedForLive": False, "crs": GRID,
            "sourceSHA256": HASH, "mapsPdfSHA256": profile["examplePdfSha256"],
            "layers": {name: {"m2": item[-1], "label": item[0]} for name, item in LAYERS.items()},
            "omitted": ["raw vegetation", "survey inventory", "imagery", "roads", "report", "contact details"],
        }
        require(digest(root / "apps/site/public/example/Redwood-Road-B.pdf") == manifest["mapsPdfSHA256"],
                "Example PDF has changed")
        (folder / "source.json").write_text(json.dumps(manifest, indent=2) + "\n", "utf8")
        (folder / FILES[-1]).write_text("".join(f"{digest(folder / f)}  {f}\n" for f in FILES[:-1]), "utf8")
        with zipfile.ZipFile(folder / ARCHIVE, "w", compression=zipfile.ZIP_DEFLATED) as z:
            for f in FILES:
                z.write(folder / f, f)
        (folder / ARCHIVE).replace(TARGET)
    print("Built restricted fictional exercise", digest(TARGET))


def check():
    ogr.UseExceptions()
    # A fresh process, distinct QGIS profile and unrelated extraction path.
    # Read only the five packaged files and compare to the fixed synthetic values.
    with tempfile.TemporaryDirectory(prefix="MapNow relocation test ") as tmp:
        folder = Path(tmp)
        with zipfile.ZipFile(TARGET) as archive:
            require(sorted(archive.namelist()) == sorted(FILES), "Unexpected package member")
            for f in FILES:
                require(archive.getinfo(f).file_size < 5000000, "Oversized handover file")
                (folder / f).write_bytes(archive.read(f))
        hashes = (folder / FILES[-1]).read_text("utf8").splitlines()
        require(hashes == [digest(folder / n) + "  " + n for n in FILES[:-1]], "Digest mismatch")
        require(json.loads((folder / "source.json").read_text("utf8"))["sourceSHA256"] == HASH, "Source mismatch")
        check_sources((folder / WORK).read_text("utf8"))
        ds = ogr.Open(str(folder / DATA), 0)
        require({l.GetName() for l in ds} == set(LAYERS), "Additional GeoPackage layer found")
        ds = None
        project = QgsProject.instance()
        require(project.read(str(folder / WORK)), "Cannot relocate project")
        layers = list(project.layerTreeRoot().layerOrder())
        require(len(layers) == len(LAYERS), "Layer count mismatch")
        shapes = {}
        for name, layer in zip(LAYERS, layers):
            require(layer.isValid() and layer.name() == LAYERS[name][0], "Invalid layer or order")
            require(layer.crs().authid() == GRID, "CRS mismatch")
            require(Path(layer.source().split("|")[0]).resolve() == (folder / DATA).resolve(), "External dependency")
            require(set(layer.fields().names()) <= {"fid","area_m2","scope"}, "Unexpected attributes")
            rows = list(layer.getFeatures())
            require(len(rows) == 1 and rows[0]["scope"] == "SYNTHETIC DRAFT", "Wrong inventory")
            geom = QgsGeometry(rows[0].geometry())
            require(geom.isGeosValid() and rows[0]["area_m2"] == LAYERS[name][5]
                    and isclose(geom.area(), LAYERS[name][5], abs_tol=1e-6), "Handover area mismatch")
            shapes[name] = geom
        require(shapes["overlap_b"].difference(shapes["works_b"]).isEmpty(), "Overlap beyond approved area")
        require(isclose(shapes["works_b"].intersection(shapes["works_a"]).area(), 21000), "Shared area changed")
        config = QgsMapSettings()
        config.setLayers(layers)
        config.setDestinationCrs(project.crs())
        config.setOutputSize(QSize(1050,720))
        config.setBackgroundColor(QColor("white"))
        frame = shapes["study_site"].boundingBox()
        frame.scale(1.16)
        config.setExtent(frame)
        rendering = QgsMapRendererParallelJob(config)
        rendering.start()
        rendering.waitForFinished()
        require(not rendering.errors(), "Map render issue")
        require(rendering.renderedImage().save(str(TEMP / "gis-handover-check.png")), "Map proof failed")
        del rendering, config, layer, layers
        project.clear()
    print(json.dumps({"test":"relocated synthetic GIS draft", "qgis":Qgis.QGIS_VERSION,
                      "layers":list(LAYERS), "fileCount":len(FILES), "sha256":digest(TARGET),
                      "relative":True, "rawSurveyOmitted":True, "approvedForLive":False}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["build","check"])
    parser.add_argument("--record", type=Path)
    args = parser.parse_args()
    if args.mode == "build" and not args.record:
        parser.error("build requires a checked MN00 release record")
    TEMP.mkdir(exist_ok=True)
    if os.environ.get("QGIS_PREFIX_PATH"):
        QgsApplication.setPrefixPath(os.environ["QGIS_PREFIX_PATH"],True)
    app = QgsApplication([], False)
    app.initQgis()
    try:
        if args.mode == "build":
            build(args.record)
        else:
            check()
    finally:
        QgsProject.instance().clear()
        app.exitQgis()
