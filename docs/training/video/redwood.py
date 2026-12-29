"""Synchronise the private Emily recording to the 28 screen directions.
Run at the repository root before render.py. Only silence is edited.
"""
from pathlib import Path
from hashlib import sha256
import subprocess, wave, textwrap, re
import numpy as np

source = Path('tmp/films/audio/redwood-take4/lesson.mp3')
assert sha256(source.read_bytes()).hexdigest() == '1f3f22d27d5863c919960eb85ff67aec1a6e7004ad5a87eeaaa8ae4113a05060'
public = Path('apps/site/public')
destination = Path('output/video')
work = Path('tmp/lesson')
for folder in (work,destination): folder.mkdir(exist_ok=True,parents=True)
rate=48000
speech = np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-nostdin','-i',source,'-f','f32le','-ac','1','-ar',str(rate),'pipe:1']),dtype='<f4')
# Voice onsets and offsets, checked against this exact take.
timing = [(0,2.672),(3.408,7.658),(8.938,12.333),(12.973,15.275),(15.805,18.71),
          (19.303,22.843),(23.313,27.673),(28.500,34.518),(35.087,40.333),
          (40.870,45.228),(45.991,49.131),(49.918,52.757),(53.332,57.452),
          (57.993,62.216),(62.95,68.060),(68.731,70.821),(71.369,77.439),
          (78.004,80.663),(81.813,85.932),(86.618,88.939),(90.083,94.740),
          (95.145,97.614),(98.234,103.173),(103.965,108.051),(108.946,112.483),
          (113.13,116.393),(117.032,121.578),(121.967,126.599)]
trims = {7:[(29.11,29.49),(31.02,31.46),(32.10,32.687)],
         8:[(36.01,36.22)],9:[(41.96,42.48)],12:[(56.11,56.39)],
         14:[(65.33,65.60)],16:[(72.90,73.26)],20:[(92.68,93.65)]}
cues = [
    (0.35, "A designer moves the works boundary during a meeting."),
    (5.05, "Which maps need changing, and can you still use the figures in your report?"),
    (10, "In MapNow, open the Redwood Road sample from Projects."),
    (15, "Everything in this exercise is fictional."),
    (19.3, "Start on the map with revision A selected."),
    (23.8, "Check the site, the proposed works, and the survey boundary."),
    (28.5, "The works overlap 1.05 hectares of native vegetation."),
    (33.34, "Choose Generate 5 drafts. MapNow draws the maps automatically."),
    (38.26, "Open a sheet. Check the design, scale and draft marking before downloading the bundle."),
    (43.85, "Keep this first set. Now return to Map, and select revision B."),
    (48.9, "The works have moved 30 metres east, on the same survey."),
    (53.8, "Generate the revised set, then open Compare."),
    (58.35, "Both designs cover 2.40 hectares. Look at the edges."),
    (63.25, "The strip added on the right crosses more vegetation than the strip removed on the left."),
    (69, "Open Footprints and condition classes. The increase is all in the degraded class."),
    (74.25, "Check which two maps were redrawn."),
    (78.3, "Select Check extract. The old area appears twice, in hectares and in square metres."),
    (84.4, "Show the context before you decide what to change."),
    (88.5, "The current sentence needs the new value, 1.29 hectares."),
    (94.7, "Keep the earlier options table as history."),
    (98.3, "Back on the map, switch to revision C. Look at the hatching."),
    (102.8, "Part of the footprint now lies outside the survey."),
    (107.35, "MapNow holds the potential clearing sheet. The overlap is unknown, never zero."),
    (113.1, "Read the omission, tick the acknowledgement, and generate 4 ready drafts."),
    (118.3, "In Drafts, select the held figure and request an ecology review."),
    (123.9, "Ask whether the survey covers the eastern edge of the new design."),
    (128.4, "A comment alone can't fill that gap. Rerun with corrected evidence."),
    (133.8, "Keep the original hold with the earlier set. These maps are internal drafts."),
]
chapters={0:'00:00  Start a sample project',4:'00:19  Generate the first set',
          8:'00:38  Compare designs A and B',16:'01:18  Check a report extract',20:'01:38  Refer a survey gap'}
lines=['MapNow by Catalise\nRedwood Road • A design revision and a survey gap\nTraining transcript  |  2 min 19 sec  |  English (Australia)',
       'This is an internal drafting exercise with fictional sites and surveys. The aerial illustration is AI-generated. The calculations use the training polygons. The screen sequence condenses waiting time. ElevenLabs generated the narration.']
vtt=['WEBVTT']
srt=[]
output=np.zeros(139*rate,dtype='<f4')
def stamp(t):
    ms=round(t*1000)
    return f'00:{ms//60000:02d}:{ms//1000%60:02d}.{ms%1000:03d}'
prev=0
for i, ((offset,text),(a,b)) in enumerate(zip(cues,timing,strict=True)):
    cut=max(0,a-.095)
    chunks=[]
    for x,y in trims.get(i,[]):
        assert cut < x < y < b and np.max(abs(speech[round(x*rate):round(y*rate)])) < .005
        chunks.append(speech[round(cut*rate):round(x*rate)])
        cut=y
    chunks.append(speech[round(cut*rate):round((b+.12)*rate)])
    section=np.concatenate(chunks)
    fade=np.linspace(0,1,rate//200)
    section[:len(fade)]*=fade
    section[-len(fade):]*=fade[::-1]
    first=round((offset-min(.095,a))*rate)
    last=first+len(section)
    assert first>=prev and last<=len(output), (i,first/rate,prev/rate)
    output[first:last]=section
    prev=last
    end=min(cues[i+1][0]-.1 if i<len(cues)-1 else 138.95, max(offset+len(text)/16.6,last/rate+.30,offset+3.22))
    assert len(text)/(end-offset)<17.0 and end>=last/rate-.17, (i,end,last/rate)
    if i in chapters: lines.extend([chapters[i],''])
    lines[-1]=(lines[-1]+' '+text).strip()
    wrap=textwrap.wrap(text,width=43,break_long_words=False)
    if len(wrap)>2 or (len(wrap)==2 and len(wrap[-1])<17):
        n=min((m.start() for m in re.finditer(' ',text)),key=lambda v:abs(len(text)/2-v))
        wrap=[text[:n],text[n+1:]]
    times=f'{stamp(offset)} --> {stamp(end)}'
    sub=f'{i+1}\n{times}\n'+'\n'.join(wrap)
    vtt.append(sub)
    srt.append(sub.replace(times,times.replace('.',',')))
lines.extend(['On-screen results','A and B each cover 2.40 ha, including 2.10 ha in common. Native vegetation overlap changes from 1.05 ha to 1.29 ha. F02 and F05 are redrawn. F01, F03 and F04 retain earlier content. In design C, 0.19 ha extends beyond survey S1. F05 and the overlap total are withheld. The other four sheets can proceed with an omission index.'])
with wave.open(str(work/'redwood.wav'),'wb') as stream:
    stream.setparams((1,2,rate,0,'NONE','not compressed'))
    stream.writeframes((np.clip(output,-1,1)*32767).round().astype('<i2').tobytes())
for p,items in [(public/'transcript.txt',lines),(public/'walkthrough.vtt',vtt),(destination/'MapNow-Training.srt',srt)]:
    p.write_text('\n\n'.join(items)+'\n',encoding='utf8',newline='\n')
print('Redwood Road',len(cues),'cues',len(output)/rate,'seconds')
