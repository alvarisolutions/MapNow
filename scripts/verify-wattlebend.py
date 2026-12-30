"""Independent read and overlay with QGIS. Run from the repository root."""
from pathlib import Path
import hashlib, json, math, os
os.environ["QT_QPA_PLATFORM"]="offscreen"
os.environ["PROJ_NETWORK"]="OFF"
from qgis.core import Qgis,QgsApplication,QgsGeometry,QgsVectorLayer,QgsProject

def verify():
    root = Path("packages/training/wattlebend").resolve()
    checks=json.loads((root/"checks.json").read_text())
    gpkg=root/checks["source"]
    drawing=root/checks["drawing"]["file"]
    for candidate, digest in ((gpkg,checks["sha256"]),(drawing,checks["drawing"]["sha256"])):
        assert hashlib.sha256(candidate.read_bytes()).hexdigest()==digest
    def near(actual,expected,limit=.001):
        assert abs(actual-expected)<limit, (actual,expected)
    data={}
    for name,count in checks["layers"].items():
        layer=QgsVectorLayer(f"{gpkg}|layername={name}",name,"ogr")
        assert layer.isValid() and layer.crs().authid()=="EPSG:7850" and layer.featureCount()==count
        data[name]=list(layer.getFeatures())
        for feature in data[name]:
            assert feature["case_id"]=="WB07" and feature["data_kind"]=="synthetic"
            assert not feature.geometry().isEmpty() and feature.geometry().isGeosValid()
    geom=lambda name:data[name][0].geometry()
    union=lambda items:QgsGeometry.unaryUnion([f.geometry() for f in items])
    site=geom("site")
    near(site.area(),checks["site"])
    near(site.symDifference(union(data["parcels"])).area(),0)
    survey=geom("survey_extent")
    veg=union([f for f in data["vegetation"] if f["is_native"]==1])
    near(union(data["vegetation"]).symDifference(survey).area(),0)
    near(sum(f.geometry().area() for f in data["vegetation"]),survey.area())
    for role in ("trees","quadrats"):
        assert all(survey.contains(f.geometry()) for f in data[role])
    assert len(set(f["label"] for f in data["lots"]))==118
    results={}
    for rev,expected in checks["plans"].items():
        works=geom("works_"+rev.lower())
        lots=[f for f in data["lots"] if rev=="A" or f["block"]!=6]
        assert len(lots)==expected["lots"]
        near(works.area(),expected["works"])
        near(works.difference(site).area(),0)
        outside=works.difference(survey).area()
        near(outside,expected["outside"])
        if outside>0:
            assert expected["overlap"] is None and rev=="C"
            near(geom("works_b").difference(works).area(),0)
            results[rev]={"outside":outside,"overlap":None}
        else:
            # Millimetre-gridded future lot divisions are drafting context.
            # The measured footprint comes exclusively from the works polygon.
            difference=works.symDifference(union([*lots,*data["streets"]])).area()
            assert difference<1, difference
            area=works.intersection(veg).area()
            near(area,expected["overlap"])
            results[rev]={"overlap":area,"lotLineRoundingM2":difference}
            for cls,amount in expected["classes"].items():
                group=union([f for f in data["vegetation"] if f["class_code"]==cls])
                near(works.intersection(group).area(),amount)
        results[rev].update(works=works.area(),lots=len(lots),outside=outside)
    # Confirm the second park accounts for the loss of proposed lots.
    green=next(f.geometry() for f in data["open_space"] if f["label"]=="Banksia Green")
    old_lots=union([f for f in data["lots"] if f["block"]==6])
    assert green.symDifference(old_lots).area()<1
    near(geom("works_a").difference(geom("works_b")).symDifference(green).area(),0,.5)
    # QGIS opens the DXF independently. Only this registered file is supplied
    # in the same MGA2020 metre grid, so no guessed transformation is used.
    layer=QgsVectorLayer(str(drawing),"Control drawing","ogr")
    assert layer.isValid()
    rows=list(layer.getFeatures())
    assert len(rows)==3,len(rows)
    def poly(f):
        g=f.geometry()
        if g.type()==2:return g
        line=g.asPolyline()
        assert line[0]==line[-1]
        return QgsGeometry.fromPolygonXY([line])
    outer,=[poly(f) for f in rows if f["Layer"]=="WB07_D_WORKS"]
    parks=[poly(f) for f in rows if f["Layer"]=="WB07_D_EXCLUDE"]
    assert len(parks)==2
    controls=checks["drawing"]["controls"]
    assert len(controls)==len(set(map(tuple,controls)))==3
    (x,y),(s,t),(u,v)=controls
    assert abs((s-x)*(v-y)-(t-y)*(u-x))>1
    vertices=[(p.x(),p.y()) for p in outer.vertices()]
    errors=[min(math.dist(point,vertex) for vertex in vertices) for point in controls]
    assert max(errors)<.001, errors
    exclusions=QgsGeometry.unaryUnion(parks)
    near(exclusions.symDifference(union(data["open_space"])).area(),0,.5)
    work=outer.difference(exclusions)
    assert work.isGeosValid() and work.difference(survey).area()<.001
    near(work.area(),checks["drawing"]["works"])
    near(work.intersection(veg).area(),checks["drawing"]["overlap"])
    results["D"]={"works":work.area(),"overlap":work.intersection(veg).area(),
                  "outside":work.difference(survey).area(),"parkExclusions":len(parks),
                  "maxControlOffsetM":max(errors),"matchedControls":len(errors)}
    print(json.dumps(dict(scope="Synthetic WB07 only. Areas in square metres.",
                     qgis=Qgis.QGIS_VERSION,crs="EPSG:7850",features=sum(checks["layers"].values()),
                     layers=len(data),site=site.area(),fixtureSha256=checks["sha256"],
                     drawingSha256=checks["drawing"]["sha256"],results=results),indent=2))

if __name__=="__main__":
    if not __debug__:raise SystemExit("Requires assertions")
    if os.getenv("QGIS_PREFIX_PATH"):QgsApplication.setPrefixPath(os.environ["QGIS_PREFIX_PATH"],True)
    app=QgsApplication([],False)
    app.initQgis()
    try: verify()
    finally:
        QgsProject.instance().clear()
        app.exitQgis()
