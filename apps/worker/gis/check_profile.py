"""Offline QA only. Never publishes figures or writes to the supplied source."""
from pathlib import Path
import json
import os
import sys

os.environ["QT_QPA_PLATFORM"] = "offscreen"
os.environ["PROJ_NETWORK"] = "OFF"
os.environ["GDAL_DISABLE_READDIR_ON_OPEN"] = "EMPTY_DIR"
try:
    from osgeo import gdal
    from qgis.PyQt.QtGui import QColor, QFont, QFontDatabase
    from qgis.core import (
        QgsApplication, QgsVectorLayer, QgsLayoutItemMap, QgsLayoutItemLabel,
        QgsLayoutPoint, QgsLayoutSize, QgsLayoutExporter, QgsPrintLayout,
        QgsProject, Qgis, QgsTextFormat, QgsFillSymbol, QgsLineSymbol, QgsSingleSymbolRenderer
    )
except ImportError:
    print(json.dumps({"state": "blocked", "reason": "Local PyQGIS and GDAL bindings required"}))
    sys.exit(2)


def main():
    project = QgsProject.instance()
    base = Path(__file__).resolve().parents[3]
    site = base / "test-kit/fixtures/MN00/MN00.gpkg"
    target = Path(os.environ.get("MAPNOW_HOME", base / ".mapnow")) / "qa"
    target.mkdir(parents=True, exist_ok=True)
    drivers = {d: gdal.GetDriverByName(d) is not None
               for d in ["GPKG", "PDF", "DXF", "DWG", "GTiff"]}
    # Offscreen Qt on Windows may start with no fonts. Load a specific QA
    # font from the same licensed Inter assets used for the hosted export.
    fonts = os.environ.get("MAPNOW_PILOT_FONTS")
    if fonts:
        for filename in ("R.ttf", "B.ttf"):
            if QFontDatabase.addApplicationFont(str(Path(fonts) / filename)) < 0:
                raise ValueError("Unable to load the supplied QA font")
    families = QFontDatabase().families()
    if not families:
        raise RuntimeError("No fonts available for the offscreen label")
    font = next((name for name in families if name == "Inter"), QFont().family())
    symbols = {
        "works_a": {"color": "#da7931", "style": "b_diagonal", "outline_color": "#ac4c12", "outline_width": "0.7"},
        "vegetation": {"color": "#b8d69c", "outline_color": "#679b54", "outline_width": "0.3"},
        "survey_extent": {"style": "no", "outline_color": "#674389", "outline_style": "dash", "outline_width": "0.45"},
        "site": {"style": "no", "outline_color": "#0d5541", "outline_width": "0.7"},
        "roads": {"line_color": "#7b867f", "line_width": "1.4"},
    }
    layers = []
    for name in ["works_a", "vegetation", "survey_extent", "site", "roads"]:
        layer = QgsVectorLayer(f"{site}|layername={name}", name, "ogr")
        if not layer.isValid() or layer.crs().authid() != "EPSG:7850":
            raise ValueError(f"Invalid source or projection for {name}")
        symbol = QgsLineSymbol if name == "roads" else QgsFillSymbol
        layer.setRenderer(QgsSingleSymbolRenderer(symbol.createSimple(symbols[name])))
        project.addMapLayer(layer)
        layers.append(layer)
    layout = QgsPrintLayout(project)
    layout.initializeDefaults()
    layout.pageCollection().pages()[0].setPageSize(QgsLayoutSize(420, 297))
    frame = QgsLayoutItemMap(layout)
    layout.addLayoutItem(frame)
    frame.attemptMove(QgsLayoutPoint(10, 24))
    frame.attemptResize(QgsLayoutSize(400, 260))
    frame.setLayers(layers)
    frame.setCrs(layers[0].crs())
    frame.zoomToExtent(layers[3].extent())
    frame.setScale(2000)
    frame.setFrameEnabled(True)
    frame.setFrameStrokeColor(QColor("#c0d2c9"))
    def label_at(text, x, y, size, colour, bold=False):
        label = QgsLayoutItemLabel(layout)
        face = QFont(font, size)
        face.setBold(bold)
        text_format = QgsTextFormat()
        text_format.setFont(face)
        text_format.setSize(size)
        text_format.setColor(QColor(colour))
        label.setTextFormat(text_format)
        label.setText(text)
        layout.addLayoutItem(label)
        label.attemptResize(QgsLayoutSize(285 if x < 100 else 100, 13 if y < 100 else 8))
        label.attemptMove(QgsLayoutPoint(x, y))
    label_at("MapNow    /    Redwood Road     ·     Design A", 10, 7, 20, "#143c31", True)
    label_at("INTERNAL DRAFT    /    SYNTHETIC MN00", 305, 9, 12, "#8a331a", True)
    label_at("Test profile only   /   Site outline   ·   Hatched works   ·   Shaded vegetation   ·   Dashed survey extent", 10, 286, 10, "#143c31")
    label_at("Grid north up     /     EPSG 7850     /     1:2,000 at A3", 314, 286, 10, "#143c31")
    result = QgsLayoutExporter(layout).exportToPdf(
        str(target / "QGIS_MN00_TEST_DRAFT.pdf"), QgsLayoutExporter.PdfExportSettings())
    if result != QgsLayoutExporter.Success:
        raise RuntimeError("Headless layout export failed")
    print(json.dumps({"state": "rendered", "qgis": Qgis.QGIS_VERSION,
                      "gdal": gdal.VersionInfo(), "drivers": drivers, "font": font,
                      "approvedForLive": False}))


if __name__ == "__main__":
    if os.environ.get('QGIS_PREFIX_PATH'):
        QgsApplication.setPrefixPath(os.environ['QGIS_PREFIX_PATH'], True)
    app = QgsApplication([], False)
    app.initQgis()
    try:
        main()
    finally:
        QgsProject.instance().clear()
        app.exitQgis()
