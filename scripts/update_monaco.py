"""Python 3.10+, pip install 'shapely>=2'. Run from any directory.
python scripts/update_monaco.py [local.osm]
OSM-derived layers © OpenStreetMap contributors, ODbL 1.0.
"""
import json
import random
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

from shapely import (LineString, MultiLineString, Point, Polygon, box, line_merge,
                     get_parts, union_all, prepare, set_precision)

S,W,N,E = 43.726,7.412,43.746,7.438
FILE = Path(__file__).resolve().parents[1]/'monacoGeo.js'
def local(lon,lat):
    # Unscaled coordinates. The renderer applies scale once, just like route.
    return ((float(lon)-7.427191)*80430,(43.739404-float(lat))*111110)

bounds=box(*local(W,N),*local(E,S))
query=f'''[out:xml][timeout:120][bbox:{S},{W},{N},{E}];
(way["highway"];way["building"];way["landuse"="grass"];way["leisure"="park"];
 way["leisure"="garden"];way["natural"="coastline"];rel(2093796););(._;>>;);out body;'''

def download():
    if len(sys.argv)>1:
        return ET.parse(sys.argv[1]).getroot()
    for url in ['https://overpass-api.de/api/interpreter?'+urllib.parse.urlencode({'data':query}),
                f'https://api.openstreetmap.org/api/0.6/map?bbox={W},{S},{E},{N}']:
        try:
            request=urllib.request.Request(url,headers={'User-Agent':'MonacoSimulator/1.0 (github.com/Cxmiloov7/f1-game)'})
            with urllib.request.urlopen(request,timeout=150) as response:
                root=ET.parse(response).getroot()
            if root.find('remark') is None and root.find('way') is not None:
                return root
        except (OSError,ET.ParseError) as exc:
            print(exc,file=sys.stderr)
    raise SystemExit('No complete OSM response. Existing layers unchanged.')

def number(txt):
    m=re.match(r'\s*(\d+(?:[.,]\d+)?)',txt or '')
    return float(m[1].replace(',','.')) if m else 0

def flat(line):
    coords=list(line.coords)
    if coords[0]==coords[-1]: coords.pop()
    return [round(x,1) for pair in coords for x in pair]

def polygons(g):
    for p in get_parts(set_precision(g.buffer(0),.1)):
        if p.geom_type=='Polygon' and p.area>1:
            yield p.simplify(.28,preserve_topology=True)

def generate():
    old=FILE.read_text(encoding='utf8')
    route=json.loads(old.split('export const route = ')[1].split(';')[0])
    circuit=LineString([local(*p) for p in route])
    # Leave the racing surface clear, including roads passing below buildings.
    keepout=circuit.buffer(7.4)
    xml=download()
    nodes={n.get('id'):local(n.get('lon'),n.get('lat')) for n in xml.findall('node')}
    # Fairmont: keep the elevated multipolygon intact. Only the foundations
    # are cut back from Boulevard Louis II, which passes underneath it.
    relation=xml.find("./relation[@id='2093796']")
    if relation is None: raise ValueError('Missing Fairmont Monte Carlo relation')
    ways={w.get('id'):w for w in xml.findall('way')}
    hotel={'relation':2093796,'levels':int(relation.find("tag[@k='building:levels']").get('v'))}
    for member in relation.findall('member'):
        way=ways[member.get('ref')]
        ring=[nodes[q.get('ref')] for q in way.findall('nd')]
        role='outer' if member.get('role')=='outer' else ('pool' if way.find("tag[@v='swimming_pool']") is not None else 'courtyard')
        if role in hotel or ring[0]!=ring[-1]: raise ValueError('Check Fairmont member geometry')
        hotel[role]=flat(LineString(ring))
        if role=='outer': site=Polygon(ring)
    if not {'outer','courtyard','pool'} <= hotel.keys(): raise ValueError('Incomplete hotel')
    hotel['supports']=[flat(p.exterior) for p in polygons(site.difference(keepout)) if p.area>4]
    streets=[]; parks=[]; buildings=[]; coastline=[]; obstacles=[]; green=[]
    widths={'primary':9,'secondary':7.5,'tertiary':7,'residential':5.6,'service':3.6,
            'unclassified':5,'living_street':4,'pedestrian':3,'steps':1.7,'footway':1.7,'path':1.4}
    for way in sorted(xml.findall('way'),key=lambda x:int(x.get('id'))):
        t={a.get('k'):a.get('v') for a in way.findall('tag')}
        pts=[nodes[n.get('ref')] for n in way.findall('nd')]
        if len(pts)<2: continue
        if t.get('natural')=='coastline': coastline.append(LineString(pts))
        h=t.get('highway','').removesuffix('_link')
        if h in widths and t.get('tunnel','no')=='no' and t.get('indoor')!='yes' and t.get('area')!='yes':
            width=min(18,number(t.get('width')) or widths[h])
            walk=h in ('steps','path','footway','pedestrian')
            for path in get_parts(LineString(pts).intersection(bounds)):
                if path.geom_type!='LineString' or path.length<.2: continue
                path=path.simplify(.24)
                streets.append([width,int(walk),flat(path),int(path.is_closed)])
                obstacles.append(path.buffer(width/2+.6,quad_segs=2))
        if len(pts)<4 or pts[0]!=pts[-1]: continue
        if t.get('building','no')!='no' and t.get('location')!='underground':
            height=number(t.get('height')) or 3.1*number(t.get('building:levels'))
            for p in polygons(Polygon(pts).buffer(0).intersection(bounds).difference(keepout)):
                if p.area<4: continue
                center=p.representative_point()
                r=int(center.distance(p.boundary)*6.9)/10
                inside=[round(center.x,1),round(center.y,1),r] if r>=2 and p.distance(circuit)<200 else []
                buildings.append([round(height,1),flat(p.exterior),inside])
                obstacles.append(p)
        if t.get('leisure') in ('park','garden') or t.get('landuse')=='grass':
            for p in polygons(Polygon(pts).buffer(0).intersection(bounds)):
                parks.append(flat(p.exterior))
                green.append(p)
    # Close the mainland shoreline on the offshore side of the rectangle.
    line=max(get_parts(line_merge(MultiLineString(coastline))),key=lambda l:l.length)
    pts=list(line.simplify(.45).coords)
    if pts[0][1]<pts[-1][1]: pts.reverse()
    if pts[0][1]<bounds.bounds[3] or pts[-1][1]>bounds.bounds[1]:
        raise ValueError('Incomplete coastline')
    sea=Polygon(pts+[(1200,pts[-1][1]),(1200,pts[0][1])]).buffer(0)
    if not sea.contains(Point(-225,430)): raise ValueError('Harbour outside sea')
    rng=random.Random(334)
    trees=[]
    cells={}
    free=union_all(green).difference(union_all(obstacles+[keepout,sea])).buffer(-1.15)
    for p in get_parts(free):
        if p.area<4: continue
        x,y,u,v=p.bounds
        prepare(p)
        for i in range(int(p.area/10)+4):
            q=p.representative_point() if i==0 else Point(rng.uniform(x,u),rng.uniform(y,v))
            if not p.contains(q): continue
            px,py=q.x,q.y
            ix,iy=int(px//6),int(py//6)
            nearby=(point for dx in [-1,0,1] for dy in [-1,0,1]
                    for point in cells.get((ix+dx,iy+dy),[]))
            if all((px-a)**2+(py-b)**2>32 for a,b in nearby):
                trees.append([round(px,1),round(py,1)])
                cells.setdefault((ix,iy),[]).append(trees[-1])
    if not all([streets,parks,trees,buildings]): raise ValueError('Missing OSM layer')
    def export(key,items):
        print(key,len(items))
        return 'export const '+key+' = [\n'+',\n'.join(json.dumps(v,separators=(',',':')) for v in items)+'\n];\n'
    data=old.split('export const coast =')[0]+export('coast',[flat(sea.exterior)])
    data+='export const pitLane ='+old.split('export const pitLane =')[1].split('export const footprints =')[0].split('// OSM ')[0]
    data+='// OSM 43.726,7.412,43.746,7.438 — scripts/update_monaco.py\n'
    data+=export('footprints',buildings)+export('streets',streets)+export('parks',parks)+export('parkTrees',trees)
    data+='export const fairmont = '+json.dumps(hotel,separators=(',',':'))+';\n'
    FILE.write_text(data,encoding='utf8')

if __name__=='__main__':
    generate()
