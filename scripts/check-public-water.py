"""One isolated QA extract. No project input, no credentials, no production import.
Use regular Python to get a new copy. Use a configured QGIS Python to verify it.
"""
import sys, json, os, hashlib, math
from pathlib import Path
from datetime import datetime, timezone
from urllib.request import urlopen
from urllib.parse import urlencode

base = "https://services.ga.gov.au/gis/rest/services/Surface_Hydrology/MapServer"
bbox = "115.56,-32.22,116.16,-31.70"
credit = ("© Commonwealth of Australia (Geoscience Australia) 2016. AusHydro contributors "
          "including Western Australian Land Information Authority (Landgate).")
licence = "https://creativecommons.org/licenses/by/4.0/"
terms = dict(where="1=1",geometry=bbox,geometryType="esriGeometryEnvelope",inSR="4326",
             spatialRel="esriSpatialRelIntersects")
fields = "objectid,featuretype,type,name,perenniality,planimetricaccuracy,featuresource,aushydro_id"
types = {2:"esriGeometryPolyline",4:"esriGeometryPolygon"}
folder = Path("output/internal/public-water")
def get(url):
    with urlopen(url,timeout=60) as response:
        data = response.read(8_000_001)
        if len(data)>8_000_000: raise ValueError("Unexpected extract size")
    doc=json.loads(data)
    if "error" in doc or doc.get("exceededTransferLimit"): raise ValueError("Incomplete response")
    return data,doc

def fetch():
    if folder.exists():raise FileExistsError("Archive the existing check before fetching another")
    source={"retrieved":datetime.now(timezone.utc).isoformat(),"service":base,"window":bbox,
            "attribution":credit,"licence":licence,"layers":{}}
    files={}
    for i,kind in types.items():
        root=f"{base}/{i}"
        _,layer=get(root+"?f=json")
        assert layer["geometryType"]==kind and "Attribution 4.0" in layer["copyrightText"]
        url=root+"/query?"+urlencode(dict(**terms,outSR="4326",outFields=fields,returnGeometry="true",orderByFields="objectid",f="geojson"))
        data,geo=get(url)
        _,total=get(root+"/query?"+urlencode(dict(**terms,returnCountOnly="true",f="json")))
        assert 0<total["count"]==len(geo["features"])==len({row["id"] for row in geo["features"]})
        files[i]=data
        source["layers"][i]=dict(url=url,name=layer["name"],sha256=hashlib.sha256(data).hexdigest(),features=total["count"])
    folder.mkdir(parents=True)
    for i,data in files.items():(folder/f"water-{i}.geojson").write_bytes(data)
    (folder/"sources.json").write_text(json.dumps(source,indent=2,ensure_ascii=False),encoding="utf-8")
    print({i:d["features"] for i,d in source["layers"].items()})

def verify():
    os.environ["PROJ_NETWORK"]="OFF"
    os.environ["QT_QPA_PLATFORM"]="offscreen"
    from qgis.core import (Qgis,QgsApplication,QgsGeometry,QgsVectorLayer,QgsCoordinateReferenceSystem,
                           QgsCoordinateTransform,QgsCoordinateTransformContext,QgsRectangle)
    if os.getenv("QGIS_PREFIX_PATH"):QgsApplication.setPrefixPath(os.environ["QGIS_PREFIX_PATH"],True)
    app=QgsApplication([],False)
    app.initQgis()
    def project():
        manifest=json.loads((folder/"sources.json").read_text(encoding="utf-8"))
        assert manifest["service"]==base and manifest["window"]==bbox
        checks={"qgis":Qgis.QGIS_VERSION,"crs":"EPSG:7850","source":"EPSG:4326","scale":250000,"layers":{},
                "use":"Context QA only. Unsuitable for local delineation or a statutory conclusion."}
        paths={}
        # 176 mm x 183 mm at 1:250,000 in MGA2020 zone 50. Keep a margin
        # inside the geographic search window and clip complete returned features.
        box=QgsRectangle(372000,6440000,416000,6485750)
        checks["frame"]=[box.xMinimum(),box.yMinimum(),box.xMaximum(),box.yMaximum()]
        frame=QgsGeometry.fromRect(box)
        area=QgsRectangle(*map(float,bbox.split(',')))
        for key,item in manifest["layers"].items():
            assert key in ("2","4")
            path=folder/f"water-{key}.geojson"
            assert hashlib.sha256(path.read_bytes()).hexdigest()==item["sha256"]
            layer=QgsVectorLayer(str(path.resolve()),item["name"],"ogr")
            assert layer.isValid() and layer.crs().authid()=="EPSG:4326"
            assert layer.featureCount()==item["features"] and area.intersects(layer.extent())
            transform=QgsCoordinateTransform(layer.crs(),QgsCoordinateReferenceSystem("EPSG:7850"),QgsCoordinateTransformContext())
            reverse=QgsCoordinateTransform(QgsCoordinateReferenceSystem("EPSG:7850"),layer.crs(),QgsCoordinateTransformContext())
            assert area.contains(reverse.transformBoundingBox(box))
            ids=set()
            count=0
            missing=0
            accuracy=set()
            error=0
            paths[key]=[]
            for feature in layer.getFeatures():
                fid=feature["objectid"]
                assert fid not in ids
                ids.add(fid)
                source=feature.geometry()
                assert source and not source.isEmpty() and source.isGeosValid()
                assert source.intersects(QgsGeometry.fromRect(area))
                projected=QgsGeometry(source)
                assert projected.transform(transform)==0 and projected.isGeosValid()
                back=QgsGeometry(projected)
                assert back.transform(reverse)==0
                for a,b in zip(source.vertices(),back.vertices(),strict=True):
                    error=max(error,math.hypot(a.x()-b.x(),a.y()-b.y()))
                if feature["planimetricaccuracy"] is not None and str(feature["planimetricaccuracy"])!="NULL":
                    accuracy.add(float(feature["planimetricaccuracy"]))
                else:missing+=1
                if not projected.intersects(frame):continue
                clipped=projected.intersection(frame)
                assert not clipped.isEmpty() and clipped.isGeosValid()
                count+=1
                measure=clipped.area() if key=='4' else clipped.length()
                point=clipped.pointOnSurface() if key=='4' else clipped.interpolate(clipped.length()/2)
                assert not point.isEmpty()
                anchor=point.asPoint()
                paths[key].append(dict(id=int(fid),name=str(feature["name"] or "").strip(),
                    kind=str(feature["featuretype"]),persistence=str(feature["perenniality"]),
                    anchor=[anchor.x(),anchor.y()],weight=measure,geometry=json.loads(clipped.asJson(3))))
            assert count>0 and error<1e-6
            checks["layers"][key]=dict(read=len(ids),visible=count,missingAccuracy=missing,
                planimetricAccuracyValues=sorted(accuracy),maxRoundTripDegrees=error,sha256=item["sha256"])
        (folder/"projected-qa.json").write_text(json.dumps(paths,separators=(",",":")),encoding="utf-8")
        checks["projectedSha256"]=hashlib.sha256((folder/"projected-qa.json").read_bytes()).hexdigest()
        (folder/"checks.json").write_text(json.dumps(checks,indent=2),encoding="utf-8")
        print(json.dumps(checks,indent=2))
    try: project()
    finally: app.exitQgis()

if __name__=="__main__":
    if not __debug__ or len(sys.argv)!=2 or sys.argv[1] not in ("fetch","verify"):
        raise SystemExit("Use fetch or verify with assertions enabled")
    (fetch if sys.argv[1]=="fetch" else verify)()
