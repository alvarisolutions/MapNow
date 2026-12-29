"""Independent headless check of the synthetic Example Road release.
Run with the QGIS Python environment and --record pointing at a fresh project
from scripts/example-assets.mjs. No source is edited and no live gate is set.
"""
from pathlib import Path
import sys
import os
import hashlib
import argparse
import json
from math import isclose
os.environ["QT_QPA_PLATFORM"] = "offscreen"
os.environ["PROJ_NETWORK"] = "OFF"
os.environ["GDAL_DISABLE_READDIR_ON_OPEN"] = "EMPTY_DIR"
from qgis.core import QgsApplication, QgsGeometry, QgsVectorLayer, Qgis
from osgeo import gdal

root = Path(__file__).resolve().parents[3]
fixture=root/'test-kit/fixtures/MN00/MN00.gpkg'
correction=root/'docs/training/inputs/MN00_S2.gpkg'

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def records(name, package=fixture):
    layer=QgsVectorLayer(f"{package}|layername={name}",name,'ogr')
    if not layer.isValid() or layer.crs().authid()!='EPSG:7850':
        raise ValueError('Invalid layer or projected grid '+name)
    features=list(layer.getFeatures())
    if not features or any(not f.geometry().isGeosValid() or f.geometry().isEmpty() for f in features):
        raise ValueError('Unusable features in '+name)
    return features

def union(features):
    result=QgsGeometry.unaryUnion([f.geometry() for f in features])
    if not result.isGeosValid() or result.isEmpty():
        raise ValueError('Unusable union')
    return result

def measure(site,works,source):
    if not site.contains(works):
        raise ValueError('Out of bounds')
    survey=union(records('survey_extent',source))
    gap=works.difference(survey)
    base={'siteM2':site.area(),'worksM2':works.area(),'gapM2':gap.area(),
          'overlapM2':None,'classes':None}
    if not gap.isEmpty():
        return base
    native=[f for f in records('vegetation',source) if f['is_native']==1]
    values={code:works.intersection(union([f for f in native if f['class_code']==code])).area()
            for code in sorted({f['class_code'] for f in native})}
    total=works.intersection(union(native)).area()
    if not isclose(sum(values.values()),total,abs_tol=1e-6):
        raise ValueError('Condition totals do not reconcile')
    return {**base,'overlapM2':total,'classes':values}

def verify(record):
    doc=json.loads(record.read_text('utf8'))
    if doc['caseId']!='MN00' or doc['srid']!=7850 or len(doc['runs'])!=3:
        raise ValueError('Pass the untouched, three-set release exercise')
    if doc['sources'][0]['hash']!=digest(fixture):
        raise ValueError('Source mismatch')
    out={'scope':'synthetic MN00 only','qgis':Qgis.QGIS_VERSION,'gdal':gdal.VersionInfo('RELEASE_NAME'),
         'fixtureSha256':digest(fixture),'figures':{},'approvedForLive':False}
    site=union(records('site'))
    drawings={k:union(records('works_'+k.lower())) for k in 'ABC'}
    for key,run in zip('ABC',doc['runs']):
        if key!=run['plan']['revision']:
            raise ValueError('Revision order mismatch')
        actual=measure(site,drawings[key],fixture)
        for k,v in actual.items():
            if run['areas'][k]!=v:
                raise ValueError(f'{key} {k} differs between QGIS and the recorded PostGIS result')
        if (actual['gapM2']>0)!=('F05' in run['held']):
            raise ValueError('Hold mismatch')
        if (actual['gapM2']>0) and any('_F05_' in name for name in run['manifest']):
            raise ValueError('Held figure was published')
        out['figures'][key]=actual
    out['sharedABm2']=drawings['A'].intersection(drawings['B']).area()
    out['newBM2']=drawings['B'].difference(drawings['A']).area()
    out['removedAM2']=drawings['A'].difference(drawings['B']).area()
    out['correctedSurveyC']=measure(site,drawings['C'],correction)
    pdf=root/'apps/site/public/example/Example-Road-B.pdf'
    if digest(pdf)!=doc['runs'][1]['manifest']['maps.pdf']:
        raise ValueError('Released PDF differs from checked run')
    out['examplePdfSha256']=digest(pdf)
    if (out['sharedABm2'],out['newBM2'],out['removedAM2'])!=(21000,3000,3000):
        raise ValueError('Shared or changed footprint mismatch')
    print(json.dumps(out,indent=2))
    target=Path(os.environ.get('MAPNOW_HOME',root/'.mapnow'))/'qa'
    target.mkdir(exist_ok=True,parents=True)
    (target/'mn00-qgis.json').write_text(json.dumps(out,indent=2)+'\n','utf8')

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--record',required=True,type=Path)
    record=args.parse_args().record
    if os.environ.get('QGIS_PREFIX_PATH'):
        QgsApplication.setPrefixPath(os.environ['QGIS_PREFIX_PATH'],True)
    app=QgsApplication([],False)
    app.initQgis()
    try:
        verify(record)
    finally:
        app.exitQgis()
