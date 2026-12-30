"""Build the Redwood Road lesson from a recorded app run and approved narration.

Run at project root after capture-training.mjs and docs/sales/build.py.
Pass --stills to inspect the cut before encoding. Supply a WAV path with
--audio, or use the private production take in tmp. Requires Pillow and FFmpeg.
"""
import argparse
from functools import lru_cache
from pathlib import Path
from shutil import copyfile
from subprocess import run
import json
import re
import sys

if Path('tmp/launch-tools').exists():
    sys.path.insert(0, str(Path('tmp/launch-tools').resolve()))
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path('tmp/frames')
PRE = Path('tmp/press')
BUILD = Path('tmp/lesson')
SITE = Path('apps/site/public')
OUT = Path('output/video')
BUILD.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)
POINTS = json.loads((ROOT / 'points.json').read_text())
WHITE = '#ffffff'
PAPER = '#f6f9f3'
INK = '#102f27'
GREEN = '#116747'
BODY = '#39574e'
PALE = '#dfeee0'
LINE = '#c5d5cb'
LIME = '#d6fd94'
ORANGE = '#97451e'
AMBER = '#ffeddc'
ACCENT = '#da5a1b'
FPS = 24
DURATION = 139
CHAPTERS = [(0, 'Start a sample project'), (19, 'Generate the first set'),
            (38, 'Compare designs A and B'), (78, 'Check a report extract'),
            (98, 'Refer a survey gap')]
# Each shot uses coordinates from the recorded screen, never recreated controls.
# (in, screenshot, source crop, target, label, heading, detail, focus label)
CUT = [
 (0,'B',(454,230,1192,802),None,'REDWOOD ROAD','A boundary\nmoves.','Which maps and report figures need to change?','MapNow training'),
 (5,'compare',(210,158,1740,895),None,'THE TASK','Check both\nversions.','Follow the changed area from the map to the report.','Fictional example'),
 (9.75,'projects',(825,84,1160,630),'open','PROJECTS','Open the\nsample.','Choose Open sample on the Projects page.','Open sample'),
 (12.9,'sample',(207,92,1745,952),'entry','NEW PROJECT','Name it\nRedwood Road.','Select MN00, the first example in the list.','MN00'),
 (15.85,'A',(412,205,1260,845),None,'REDWOOD ROAD','Practise with\nfictional data.','Use only the training brief and its survey.','Synthetic project'),
 (19,'A',(1322,86,838,540),'design','MAP','Begin with\nrevision A.','Check the design letter before reading the map.','Revision A'),
 (23.55,'A',(16,257,1585,809),(1294,466,93,488),'LAYERS','Check the\nboundaries.','Find the site, the orange works outline and the dashed survey limit.','Survey S1'),
 (28.25,'A',(1246,506,914,611),'overlap','AREA SUMMARY','Read the\noverlap.','The works cover 2.40 ha. Only part of that area overlaps native vegetation.','1.05 ha'),
 (33.25,'A',(1182,767,978,628),'generate','DRAFT SET','Create the\nfirst set.','MapNow automatically draws five maps from the confirmed brief.','Generate 5 drafts'),
 (36.45,'draftA',(0,78,1220,845),'sheet','DRAFTS','Open a sheet.','Choose F05 to inspect the potential clearing figure.','F05'),
 (38,'draftA',(482,111,1645,1090),None,'PRINT PREVIEW','Check the\ndraft.','Read the title block, design letter and scale. Confirm the internal draft mark.','Design A'),
 (41.3,'bundleA',(490,700,1110,682),'download','DRAFTS','Save the\nbundle.','Keep the maps, table and source record together.','Download bundle'),
 (44,'bundleA',(674,0,1045,565),(881,6,164,67),'NAVIGATION','Return to\nMap.','Leave the first set in place.','Map'),
 (46,'B',(1322,86,838,540),'design','MAP','Select the\nnext design.','Change only the Design field. Keep survey S1.','Revision B'),
 (48.65,'B',(451,218,1200,802),(1214,644,146,254),'MAP','Check the\neastern edge.','The footprint moved east. The survey stayed in place.','30 m east'),
 (53.55,'B',(1208,778,952,617),'generate','DRAFT SET','Generate\nagain.','Create a second set from revision B.','Generate 5 drafts'),
 (55.8,'draftB',(813,0,1075,574),'compare','NAVIGATION','Open\nCompare.','Put the two draft sets side by side.','Compare'),
 (58,'compare',(199,100,1762,992),None,'COMPARE','Same area.\nNew position.','Each design covers 2.40 ha. Their common area is 2.10 ha.','2.40 ha each'),
 (63,'compare',(227,263,1702,812),(1668,471,78,326),'COMPARE','Follow the\ntwo edges.','The gain on the right crosses more native vegetation than the loss on the left.','+0.24 ha'),
 (68.95,'compare',(220,758,1180,615),(263,1120,404,48),'COMPARE','Open the\nbreakdown.','Select Footprints and condition classes.','Compare by class'),
 (71.1,'class',(227,338,1710,783),'degraded','CONDITION CLASSES','Find the\nincrease.','Degraded rises from 0.48 to 0.72 ha. Good stays at 0.57 ha.','+0.24 ha'),
 (74,'class',(217,98,1104,571),(260,322,774,48),'CHANGE RECORD','Check the\nredraws.','Development footprint and Potential clearing changed. Three figures were reused.','F02 and F05'),
 (78,'extract',(215,689,1730,655),'check','REPORT TEXT','Check the\nextract.','Compare the report with the new F05 area.','Check extract'),
 (81,'hits',(225,748,1021,618),(580,1069,148,179),'MATCHES','Find both\nold values.','1.05 ha and 10,500 m² are the same area.','2 matches'),
 (84.25,'hits',(1236,947,727,427),'context','MATCHES','Read the\ncontext.','Open the surrounding text for the first match.','Show context'),
 (88.25,'choices',(1250,924,726,402),'first','CURRENT WORDING','Flag the\ncurrent value.','Choose Update needed. Edit the source report to say 1.29 ha, then recheck it.','1.29 ha'),
 (94.55,'choices',(1250,924,726,402),'second','EARLIER OPTIONS','Keep the\nhistory.','The earlier table is still correct for the previous option.','Historical'),
 (98,'C',(1322,86,838,540),'design','MAP','Choose\nrevision C.','Keep survey S1 and check the eastern edge again.','Revision C'),
 (101,'C',(790,357,842,642),(1325,635,69,276),'SURVEY COVERAGE','Find the\nhatched strip.','Part of the works now sits outside the survey.','0.19 ha gap'),
 (105,'C',(1185,580,975,709),'gap','AREA SUMMARY','Read the gap\nseparately.','The gap measures missing survey coverage. It cannot tell you the native overlap.','0.19 ha gap'),
 (107.6,'C',(1240,594,920,612),(1682,POINTS['C']['gap'][1]-48,453,32),'POTENTIAL CLEARING','Keep F05\non hold.','The total is unknown. Never enter zero in its place.','Withheld'),
 (111.05,'C',(1155,788,1005,607),'generate','DRAFT SET','Continue with\nfour sheets.','Open the partial set and check what will be left out.','4 of 5 eligible'),
 (113,'omit',(583,390,993,617),(718,738,347,61),'OMISSIONS','Read and\nacknowledge.','Confirm that F05 is omitted from this set.','F05 held'),
 (115.5,'omit',(583,390,993,617),'accept','OMISSIONS','Generate the\nready drafts.','The partial bundle keeps a record of the omission.','4 ready drafts'),
 (118,'held',(0,101,1078,779),'f05','DRAFTS','Select the\nheld figure.','Open F05 to view its saved evidence.','F05 held'),
 (120.25,'held',(1154,510,1006,665),'review','DRAFTS','Ask ecology\nto review.','Send the specific coverage question with the held draft.','Request review'),
 (123.6,'refer',(539,338,1083,693),'save','SPECIALIST REVIEW','Name the\nmissing area.','Ask whether survey S1 covers the eastern edge of revision C.','Create review task'),
 (128.25,'task',(177,157,1726,685),'attach','REVIEWS','Require new\nevidence.','A reply cannot fill a coverage gap. Attach a checked replacement survey.','Attach source'),
 (131.2,'task',(180,267,1760,700),'run','REVIEWS','Rerun the\nsame design.','Check revision C with the corrected source in a new set.','Prepare rerun'),
 (133.65,'held',(527,170,1589,1106),None,'REVIEW RECORD','Preserve the\noriginal hold.','Keep the earlier set with survey S1 and its recorded omission.','Internal drafts'),
 (136.3,'C',(445,202,1205,837),None,'REDWOOD ROAD','Review before\nexternal use.','A mapped overlap alone cannot establish permission to clear.','Internal drafts')
]

@lru_cache(None)
def font(key, size):
    return ImageFont.truetype(str(PRE / (key + '.ttf')), size)

def logo(im, x, y, dark=False):
    kind = '-Reversed' if dark else ''
    word = Image.open(f'output/brand/MapNow{kind}.png').convert('RGBA')
    tile = word.resize((round(word.width*59/word.height),59),Image.Resampling.LANCZOS)
    im.paste(tile,(x,y),tile)

def wordwrap(text, width, f):
    text = re.sub(r'(?<=\d) (?=ha\b|m²)', '\u00a0', text)
    lines = []
    current = ''
    for word in text.split(' '):
        attempt = (current + ' ' + word).strip()
        if current and f.getlength(attempt) > width:
            lines.append(current)
            current = word
        else:
            current = attempt
    return lines + [current]

def fit(text, width, size, weight='B'):
    while max(font(weight,size).getlength(s) for s in text.split('\n'))>width:
        size -= 1
    assert size>=21, text
    return font(weight,size)

def art(im, source, frame, r=20, border=True):
    x,y,w,h = frame
    mim = Image.new('L',(w,h),0)
    ImageDraw.Draw(mim).rounded_rectangle((0,0,w-1,h-1),r,fill=255)
    shadow = Image.new('L',(w+112,h+112),0)
    ImageDraw.Draw(shadow).rounded_rectangle((56,67,w+56,h+60),r+2,fill=37)
    shadow = shadow.filter(ImageFilter.GaussianBlur(22))
    im.paste('#042515',(x-56,y-56,x+w+56,y+h+56),shadow)
    im.paste(source.resize((w,h),Image.Resampling.LANCZOS),(x,y),mim)
    if border:
        ImageDraw.Draw(im).rounded_rectangle((x,y,x+w-1,y+h-1),r,outline=LINE,width=2)

def poster():
    im = Image.new('RGB',(1920,1080),INK)
    d = ImageDraw.Draw(im)
    logo(im,95,94,True)
    d.rectangle((96,324,149,327),fill=LIME)
    d.text((170,312),'REDWOOD ROAD',fill=LIME,font=font('B',31),anchor='lt')
    d.text((92,391),'A boundary',fill=WHITE,font=font('B',104),anchor='lt')
    d.text((92,519),'moves.',fill=LIME,font=font('B',104),anchor='lt')
    d.text((98,706),'Follow a design revision',fill=WHITE,font=font('M',46),anchor='lt')
    d.text((98,773),'from map to report.',fill=WHITE,font=font('M',46),anchor='lt')
    d.text((98,932),'Training    /    2 min 19 sec',fill='#bcd7c9',font=font('M',32),anchor='lt')
    shot = Image.open(ROOT / 'B.png').convert('RGB')
    art(im, shot.crop((442,151,1634,1247)), (838,95,982,903),30,False)
    im.save(SITE/'walkthrough.webp',quality=92,method=5)
    im.resize((960,540),Image.Resampling.LANCZOS).save(BUILD/'poster.jpg',quality=94)

def shot(spec,idx):
    start,key,crop,target,brow,heading,detail,action = spec
    chapter = max(i for i,(t,_) in enumerate(CHAPTERS) if start>=t)
    warning = start >= 101 and start < 136.3
    main = ORANGE if warning else GREEN
    im = Image.new('RGB',(1920,1080),PAPER)
    d = ImageDraw.Draw(im)
    logo(im,76,56)
    d.line((379,62,379,102),fill=LINE,width=2)
    d.text((417,70),'Redwood Road',fill=BODY,font=font('M',31),anchor='lt')
    d.text((1828,70),CHAPTERS[chapter][1],fill=INK,font=font('M',31),anchor='rt')
    for n in range(5):
        s = 78+n*355
        d.rounded_rectangle((s,155,s+337,162),4,fill=GREEN if n<=chapter else LINE)
    d.rectangle((80,298,124,301),fill=main)
    d.text((143,289),brow,font=fit(brow,393,26),fill=main,anchor='lt')
    f=fit(heading,484,68)
    for n,line in enumerate(heading.split('\n')):
        d.text((76,355+79*n),line,fill=INK,font=f,anchor='lt')
    f = font('R',35)
    body = wordwrap(detail,475,f)
    if len(body)>5:
        f=font('R',32)
        body=wordwrap(detail,475,f)
    assert len(body)<=5,body
    for n,line in enumerate(body):
        d.text((79,546+48*n),line,fill=BODY,font=f,anchor='lt')
    f=fit(action,410,36)
    d.rounded_rectangle((78,813,130+f.getlength(action),889),15,AMBER if warning else PALE)
    d.text((104,850),action,fill=main,font=f,anchor='lm')
    sx,sy,w,h = crop
    raw = Image.open(ROOT/(key+'.png')).convert('RGB')
    assert 0<=sx and 0<=sy and sx+w<=raw.width and sy+h<=raw.height, (key,crop)
    source = raw.crop((sx,sy,sx+w,sy+h))
    scale = min(1246/w,730/h)
    ww,hh = round(w*scale),round(h*scale)
    x0,y0 = 1208-ww//2,569-hh//2
    art(im,source,(x0,y0,ww,hh))
    pos = None
    if target:
        tx,ty,tw,th = POINTS[key][target] if isinstance(target,str) else target
        assert tx>=sx and ty>=sy and tx+tw<=sx+w and ty+th<=sy+h, (key,target,crop)
        box = (round(x0+(tx-sx)*scale-9),round(y0+(ty-sy)*scale-9),
               round(x0+(tx+tw-sx)*scale+9),round(y0+(ty+th-sy)*scale+9))
        d.rounded_rectangle(box,13,outline=WHITE,width=10)
        d.rounded_rectangle(box,13,outline=ACCENT,width=6)
        # Preserve the highlight on read-only evidence, without suggesting
        # a mouse click or covering a value that needs to be read.
        static_value = brow in {'LAYERS', 'AREA SUMMARY', 'CONDITION CLASSES',
                                'CHANGE RECORD', 'SURVEY COVERAGE', 'POTENTIAL CLEARING'}
        static_region = isinstance(target, tuple) and (
            brow in {'MAP', 'MATCHES', 'OMISSIONS'} or
            (brow == 'COMPARE' and heading.startswith('Follow')))
        if not (static_value or static_region):
            pos = (round(box[2]-min(42,(box[2]-box[0])*.2)), box[3]-3)
    im.save(BUILD/f'cut-{idx:02}.png',compress_level=2)
    return pos

def pointer():
    # Transparent, antialiased pointer with an action halo.
    for j in [0,1]:
        im=Image.new('RGBA',(512,512))
        d=ImageDraw.Draw(im)
        if j:
            d.ellipse((98,98,414,414),fill=(251,138,54,90),outline='#e26116',width=17)
        pts = [(64,64),(69,108),(78,98),(85,114),(94,110),(87,94),(101,93),(64,64)]
        pts = [(x*4,y*4) for x,y in pts]
        d.line(pts,fill=WHITE,width=24,joint='curve')
        d.polygon(pts,fill='#102720')
        im.resize((128,128),Image.Resampling.LANCZOS).save(BUILD/f'pointer{j}.png')

def render_stills():
    poster()
    pointer()
    timeline=['ffconcat version 1.0']
    coordinates=[]
    for i,spec in enumerate(CUT):
        end = CUT[i+1][0] if i+1<len(CUT) else DURATION
        point = shot(spec,i)
        timeline.extend([f"file 'cut-{i:02}.png'",'option framerate 24',f'duration {end-spec[0]:.5f}'])
        if point:
            coordinates.append([spec[0],end,*point])
        print('Photograph',i,spec[1],flush=True)
    timeline.extend([f"file 'cut-{i:02}.png'",'option framerate 24'])
    (BUILD/'timeline.txt').write_text('\n'.join(timeline)+'\n',encoding='utf8')
    (BUILD/'targets.json').write_text(json.dumps(coordinates))

def encode(audio):
    coordinates=json.loads((BUILD/'targets.json').read_text())
    def movement(axis,pulse):
        terms=[]
        for t,end,x,y in coordinates:
            dur=end-t
            t0=t+min(.65,dur*.2)
            length=min(.64,dur*.24)
            click=t0+length+.12
            if pulse:
                expr=f'between(t,{click:.3f},{click+.22:.3f})'
                v=str(x if axis==0 else y)
            else:
                expr=f'between(t,{t0:.3f},{end-.15:.3f})'
                motion=-130 if axis==0 else (93 if y<800 else -93)
                v=f'{[x,y][axis]}+({motion})*pow(1-clip((t-{t0:.3f})/{length:.3f},0,1),3)'
            terms.append(expr+'*(256+('+v+'))')
        return '-320+'+'+'.join(terms)
    filters = '[0:v]fps=24,format=yuv420p[cut];\n'
    for p in range(2):
        filters += f'[{["cut","pointed"][p]}][{1+p}:v]overlay=x=\'{movement(0,p)}\':y=\'{movement(1,p)}\':eval=frame:repeatlast=1[{["pointed","lesson"][p]}]'
        if p==0: filters += ';\n'
    (BUILD/'motion.txt').write_text(filters,encoding='utf8')
    destination=BUILD/'MapNow-Training.mp4'
    args=['ffmpeg','-y','-nostdin','-loglevel','warning','-filter_complex_threads','2',
          '-f','concat','-safe','0','-i',BUILD/'timeline.txt','-i',BUILD/'pointer0.png',
          '-i',BUILD/'pointer1.png','-i',audio,'-i',OUT/'MapNow-Training.srt',
          '-f','ffmetadata','-i','docs/training/video/chapters.txt',
          '-/filter_complex',BUILD/'motion.txt','-map','[lesson]','-map','3:a:0','-map','4:s:0',
          '-map_chapters','5','-metadata','title=MapNow | A boundary moves',
          '-metadata','artist=MapNow','-metadata:s:s:0','language=eng','-metadata:s:s:0','title=English',
          '-c:s','mov_text','-disposition:s:0','0','-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast',
          '-crf','18','-threads','3','-g','48','-af','aformat=channel_layouts=mono,loudnorm=I=-16:TP=-2.5:LRA=8,aresample=48000,apad',
          '-ar','48000','-ac','1','-c:a','aac','-b:a','128k','-movflags','+faststart',
          '-progress',BUILD/'encode-progress.txt','-t',str(DURATION),destination]
    run(args,check=True)
    copyfile(destination,SITE/'walkthrough.mp4')
    copyfile(destination,OUT/destination.name)
    print('Finished',destination.stat().st_size,'bytes')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--stills',action='store_true')
    parser.add_argument('--encode',action='store_true')
    parser.add_argument('--audio',type=Path)
    a=parser.parse_args()
    if not a.encode:
        render_stills()
    if not a.stills:
        encode(a.audio or BUILD/'redwood.wav')
