"""Create the independent, fictional Wattlebend package (never a source of live data).
Python with GDAL and Shapely 2.1.2. Output goes to a new directory for review.
Grid controls are authored in the local design plane and stored in MGA2020/50.
The aerial artwork is a separate illustration and is never read by this script.
"""
from pathlib import Path
import hashlib, json, math, sys
from osgeo import gdal, ogr, osr
from shapely import affinity, set_precision
from shapely.geometry import LineString, Polygon, MultiPolygon, Point, box
from shapely.ops import unary_union

gdal.UseExceptions()
ogr.UseExceptions()
gdal.SetConfigOption('OGR_CURRENT_DATE', '2026-12-29T00:00:00.000Z')
dst = Path(sys.argv[1])
dst.mkdir(parents=True, exist_ok=False)
file = dst/'WB07.gpkg'
ds = ogr.GetDriverByName('GPKG').CreateDataSource(str(file), options=['VERSION=1.3'])
crs = osr.SpatialReference()
crs.ImportFromEPSG(7850)
crs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
def ground(g):
    return set_precision(set_precision(affinity.affine_transform(g,[0.65,0,0,-0.65,401000.8,6458932.8]),0.001),0)
def smooth(g, radius=10):
    return g.buffer(radius,quad_segs=4).buffer(-2*radius,quad_segs=4).buffer(radius,quad_segs=4).simplify(1.6)
def outline(*xy):
    return Polygon(list(zip(xy[::2],xy[1::2])))
def band(*xy):
    return LineString(list(zip(xy[::2],xy[1::2])))
counts={}
def put(name, rows, *, project=True):
    fields=dict(case_id='WB07',data_kind='synthetic')
    for g,properties in rows:
        fields.update(properties)
    types={g.geom_type for g,_ in rows}
    kind=next(iter(types)) if len(types)==1 else 'MultiPolygon'
    assert types <= {'Polygon','MultiPolygon'} or len(types)==1
    layer=ds.CreateLayer(name,crs,getattr(ogr,'wkb'+kind),options=['SPATIAL_INDEX=NO','GEOMETRY_NAME=geom'])
    for key,x in fields.items():
        layer.CreateField(ogr.FieldDefn(key,ogr.OFTInteger if isinstance(x,int) else ogr.OFTString))
    for g,props in rows:
        if project:g=ground(g)
        if g.geom_type!=kind:g=MultiPolygon([g])
        assert g.is_valid and not g.is_empty,(name,props)
        row=ogr.Feature(layer.GetLayerDefn())
        row.SetGeometry(ogr.CreateGeometryFromWkb(g.wkb))
        row.SetField('case_id','WB07')
        row.SetField('data_kind','synthetic')
        for k,x in props.items():row.SetField(k,x)
        layer.CreateFeature(row)
    counts[name]=len(rows)

# Four cadastral lots cut from a common outer boundary. Segments shared by
# parcels use one sequence of coordinates so they do not create false gaps.
site=outline(305,845,333,574,363,503,353,349,414,268,588,196,823,223,929,281,1116,292,1198,337,1231,522,1213,697,1208,845)
def side(x,y): return x-(y-510)*.08
parcels=[]
for i,(a,b) in enumerate(zip([0,546,750,972],[546,750,972,1536])):
    poly=site.intersection(Polygon([(side(a,0),0),(side(b,0),0),(side(b,1024),1024),(side(a,1024),1024)]))
    parcels.append((poly,dict(label=f'Lot {182+i}',plan='DP 64092')))
# Parcel union defines the reference site without slivers from grid rounding.
site_m=unary_union([ground(g) for g,_ in parcels])
assert site_m.geom_type=='Polygon'
put('site',[(site_m,dict(label='Wattlebend'))],project=False)
put('parcels',parcels)
put('roads',[(band(-320,871,305,866,693,865,1116,864,1378,865,1900,870),dict(label='Sheoak Rise')),
             (band(1378,865,1387,826,1411,744,1424,692,1429,640,1425,581,1402,485,1352,316,1302,144,1263,0,1218,-210),dict(label='Tuart Way'))])

# Subdivision plan. A through street and two entries serve nine curved blocks.
# Plans B and C dedicate the southern central block to additional open space.
def design(x,y):
    return (x-(y-494)*.122+11*math.sin((y-480)/64),
            y+((802-y)/530+.19)*(18*math.cos((x-464)/66)-13*math.sin((x-487)/107)))
def chain(a,b,step=18):
    n=max(1,math.ceil(math.dist(a,b)/step))
    return [design(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n) for k in range(n)]
def patch(poly,step=18):
    raw=list(poly.exterior.coords)
    return Polygon([pt for a,b in zip(raw,raw[1:]) for pt in chain(a,b,step)])
def rect(x,y,r,b,radius=0):
    f=box(x+radius,y+radius,r-radius,b-radius)
    if radius:f=f.buffer(radius,quad_segs=3)
    return patch(f)
xs=[452,674,883,1092]
ys=[378,506,637,770]
blocks=[]
lots=[]
parks=[]
for i,(x,r) in enumerate(zip(xs,xs[1:])):
    for j,(t,b) in enumerate(zip(ys,ys[1:])):
        x1,x2=x+(16 if i==1 else 12),r-(16 if i==0 else 12)
        y1,y2=t+12,b-12
        bl=rect(x1,y1,x2,y2,9)
        blocks.append(bl)
        # Park boundaries are independent of vegetation condition.
        if (i,j) in [(2,1),(1,2)]:
            parks.append((bl,dict(label='Brook Park' if i==2 else 'Banksia Green',since='A' if i==2 else 'B')))
            if i==2:continue
        # Split by the common midpoint and shared divider polylines.
        from shapely.ops import split
        splitters=[LineString(chain((x1-3,(y1+y2)/2),(x2+3,(y1+y2)/2))+[design(x2+3,(y1+y2)/2)])]
        count=7 if i!=0 else 8
        for m in range(1,count):
            u=x1+(x2-x1)*m/count
            splitters.append(LineString(chain((u,y1-4),(u,y2+4))+[design(u,y2+4)]))
        ordered=[]
        for row in sorted(split(bl,splitters[0]).geoms,key=lambda z:z.centroid.y):
            pieces=[row]
            for cutter in splitters[1:]:
                pieces=[part for f in pieces for part in split(f,cutter).geoms]
            assert len(pieces)==count
            ordered.extend(sorted(pieces,key=lambda z:z.centroid.x))
        for n,lot in enumerate(ordered):
            lots.append((lot,dict(label=str(101+len(lots)),block=i*3+j+1)))
parks.reverse()
put('open_space',parks)
put('lots',lots)
outline_dev=rect(440,366,1104,782,28)
entries=[rect(x-w,760,x+w,845) for x,w in [(674,16),(1092,12)]]
roadedge=unary_union([outline_dev,*entries]).intersection(site)
carriage=roadedge.difference(unary_union(blocks))
put('streets',[(carriage,dict(label='Road reserves'))])
park_a=parks[0][0]
park_b=parks[1][0]
assert parks[0][1]['since']=='A'
a=roadedge.difference(park_a)
b=a.difference(park_b)
works=[ground(w).intersection(site_m) for w in [a,b]]
# Use shared vertices instead of re-rounding a new intersection on the east
# edge. A pure extension must not report even a tiny loss of the prior area.
def extend(points):
    boundary=list(works[1].exterior.coords)
    shared=[v for v in boundary if v[0]>401690 and 6458479<v[1]<6458542]
    assert len(shared)==6
    edge=sorted(shared,key=lambda v:v[1])
    addition=Polygon(edge+[tuple(ground(Point(x,y)).coords[0]) for x,y in points])
    out=works[1].union(addition)
    assert out.covers(works[1]) and out.is_valid
    return out
works.append(extend([(1178,586),(1200,657),(1166,693)]))
for rev,w in zip('abc',works):
    assert site_m.covers(w)
    put('works_'+rev,[(w,dict(revision=rev.upper(),drawing='WB-214',label='Disturbance '+rev.upper()))],project=False)
survey=outline(218,302,384,194,667,142,1114,217,1164,351,1159,576,1141,709,1165,900,238,902)
put('survey_extent',[(survey,dict(label='Survey S1'))])
# Naturalistic inventory patches. The southern pasture and open ground are
# explicitly mapped as non-native. Gaps in the east remain genuinely unknown.
north=smooth(outline(89,75,1166,71,1304,310,1221,352,1141,337,1099,320,1040,334,1008,279,958,302,916,317,892,289,877,334,851,311,804,313,769,290,715,304,700,270,679,319,657,310,644,274,582,303,548,261,493,292,444,260,421,221,369,254,332,259,316,308,261,340,139,351),12)
west=smooth(outline(304,308,391,340,424,375,474,358,495,390,466,414,416,408,407,383,371,396,355,439,368,494,402,499,407,537,358,535,325,604,378,589,399,618,354,652,306,669,241,652),10)
centre=smooth(outline(850,525,875,486,924,467,951,485,994,513,999,541,977,547,981,579,955,607,918,625,881,599,851,603,866,565,838,554),9)
south=smooth(outline(554,757,593,730,623,712,596,681,619,652,688,647,700,671,766,647,810,676,836,626,878,615,912,658,880,698,838,708,813,734,735,754,693,742,667,771,620,747,584,779),10)
east=smooth(outline(1032,729,1051,694,1081,707,1114,694,1126,743,1103,783,1077,747,1048,758),8)
scattered=unary_union([Point(x,y).buffer(r,quad_segs=4) for x,y,r in [(607,552,25),(668,480,21),(755,421,22),(972,430,13),(1042,449,23),(1095,422,17),(520,620,15),(539,617,13),(500,667,22)]])
survey_m=ground(survey)
left=survey_m
veg=[]
for typ,geom in [('very_good',north),('good',unary_union([west,centre,east])),('degraded',unary_union([south,scattered]))]:
    f=left.intersection(ground(geom))
    veg.append((f,dict(class_code=typ,is_native=1)))
    left=left.difference(f)
veg.append((left,dict(class_code='completely_degraded',is_native=0)))
assert abs(sum(f.area for f,_ in veg)-survey_m.area)<0.01
put('vegetation',veg,project=False)
put('quadrats',[(Point(x,y),dict(label='Q%02d'%i)) for i,(x,y) in enumerate([(482,240),(806,262),(428,386),(900,538),(764,709),(1100,735)],1)])
put('trees',[(Point(x,y),dict(label='T%02d'%i)) for i,(x,y) in enumerate([(404,376),(662,480),(752,420),(1098,418),(609,553),(848,661),(520,622),(1026,453)],1)])
brook=band(-130,20,45,88,105,130,138,156,200,180,243,158,293,143,329,148,361,174,402,192,423,191,463,155,509,145,566,149,603,158,656,188,730,207,786,206,840,191,878,197,913,223,936,228,960,216,985,193,1006,205,1028,235,1090,253,1135,267,1238,255,1305,238,1380,247,1650,312)
tributary=band(-45,790,37,741,103,729,127,691,105,653,114,599,110,534,125,503,167,451,208,431,221,409,203,359,220,328,214,265,227,218,200,180)
outlet=band(968,514,936,476,936,425,903,395,902,356,933,316,907,273,913,223)
put('drainage',[(brook,dict(class_code='major_non_perennial',label='Wattle Brook')),(tributary,dict(class_code='minor_non_perennial',label='Mallee Drain')),(outlet,dict(class_code='minor_non_perennial',label='Eastern swale'))])
cc=smooth(outline(984,157,1087,104,1152,96,1221,119,1264,149,1275,190,1231,214,1188,240,1157,283,1088,281,1030,260,997,217),15)
re=smooth(outline(101,186,138,148,202,141,246,176,272,245,245,312,269,371,225,408,207,485,110,538,66,509,117,420,169,398,144,367,178,314,169,281,120,244),9)
mu=smooth(outline(836,250,898,256,954,275,969,331,947,386,912,412,866,392,848,365,875,310),13)
put('wetlands',[(g,dict(class_code=code,label=name)) for g,code,name in [(cc,'conservation','WB 201'),(re,'resource_enhancement','WB 202'),(mu,'multiple_use','WB 203')]])
ds=None
stats={}
for rev,w in zip('ABC',works):
    crossing=w.difference(survey_m).area
    assert (crossing>0)==(rev=='C')
    values={k['class_code']:w.intersection(g).area for g,k in veg if k['is_native']}
    stats[rev]=dict(works=w.area, outside=crossing,overlap=None if crossing else sum(values.values()),classes=None if crossing else values,lots=sum(1 for _,q in lots if rev=='A' or q['block']!=6))
summary=dict(id='WB07',sourceDate='2026-12-29',source='WB07.gpkg',sha256=hashlib.sha256(file.read_bytes()).hexdigest(),layers=counts,site=site_m.area,plans=stats)
# A separately issued CAD revision adds an eastern work area. Three closed
# LWPOLYLINE entities define the outer footprint and two excluded parks.
# Approved controls, unit and coordinate reference are fixed by this package.
d=extend([(1127,596),(1132,676),(1119,691)])
assert site_m.covers(d) and survey_m.covers(d) and len(d.interiors)==2
pairs=[(0,"SECTION"),(2,"HEADER"),(9,"$ACADVER"),(1,"AC1015"),(9,"$INSUNITS"),(70,6),
       (0,"ENDSEC"),(0,"SECTION"),(2,"ENTITIES")]
for i,ring in enumerate([d.exterior,*d.interiors]):
    coords=list(ring.coords)[:-1]
    name='WB07_D_WORKS' if not i else 'WB07_D_EXCLUDE'
    pairs.extend([(0,"LWPOLYLINE"),(5,str(100+i)),(100,"AcDbEntity"),(8,name),
                  (100,"AcDbPolyline"),(90,len(coords)),(70,1)])
    for x,y in coords:pairs.extend([(10,f"{x:.3f}"),(20,f"{y:.3f}")])
pairs.extend([(0,"ENDSEC"),(0,"EOF")])
cad=dst/'WB07_works_D.dxf'
cad.write_bytes(''.join(f'{k:3d}\r\n{v}\r\n' for k,v in pairs).encode('ascii'))
summary['drawing']=dict(file=cad.name,sha256=hashlib.sha256(cad.read_bytes()).hexdigest(),srid=7850,
    controls=[list(v) for v in list(d.exterior.coords)[::len(d.exterior.coords)//3][:3]],
    works=d.area,overlap=sum(d.intersection(g).area for g,k in veg if k['is_native']))
(dst/'checks.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf8')
print(json.dumps(summary,indent=2))
