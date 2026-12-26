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
    from qgis.core import (
        QgsApplication, QgsVectorLayer, QgsLayoutItemMap, QgsLayoutItemLabel,
        QgsLayoutPoint, QgsLayoutSize, QgsLayoutExporter, QgsPrintLayout,
        QgsProject, Qgis
    )
except ImportError:
    print(json.dumps({"state": "blocked", "reason": "Local PyQGIS and GDAL bindings required"}))
    sys.exit(2)


def main():
    project = QgsProject.instance()
    base = Path(__file__).resolve().parents[3]
    site = base / "test-kit/fixtures/MN00/MN00.gpkg"
    target = base / ".mapnow" / "qa"
    target.mkdir(parents=True, exist_ok=True)
    drivers = {d: gdal.GetDriverByName(d) is not None
               for d in ["GPKG", "PDF", "DXF", "DWG", "GTiff"]}
    layers = []
    for name in ["works_a", "vegetation", "survey_extent", "site", "roads"]:
        layer = QgsVectorLayer(f"{site}|layername={name}", name, "ogr")
        if not layer.isValid() or layer.crs().authid() != "EPSG:7850":
            raise ValueError(f"Invalid source or projection for {name}")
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
    label = QgsLayoutItemLabel(layout)
    label.setText("INTERNAL DRAFT   /   SYNTHETIC MN00   /   QGIS profile test only   /   1:2,000 at A3")
    label.adjustSizeToText()
    layout.addLayoutItem(label)
    label.attemptMove(QgsLayoutPoint(10, 8))
    result = QgsLayoutExporter(layout).exportToPdf(
        str(target / "QGIS_MN00_TEST_DRAFT.pdf"), QgsLayoutExporter.PdfExportSettings())
    if result != QgsLayoutExporter.Success:
        raise RuntimeError("Headless layout export failed")
    print(json.dumps({"state": "rendered", "qgis": Qgis.QGIS_VERSION,
                      "gdal": gdal.VersionInfo(), "drivers": drivers,
                      "approvedForLive": False}))


if __name__ == "__main__":
    app = QgsApplication([], False)
    app.initQgis()
    try:
        main()
    finally:
        QgsProject.instance().clear()
        app.exitQgis()
