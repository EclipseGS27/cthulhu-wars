# Traces the borders of the Areas from the painted boards, once: each pixel of client/maps/areas-*.png holds the number of its Area
# (its place in AR below, from 1). Run from the project folder after changing a board. EXTRA are hints where the painting is hard to read.
import cv2,re
import numpy as np
from PIL import Image
src=open('client/formation.ts').read()
Z={k:list(map(float,v.split(','))) for k,v in re.findall(r"(\w+):\[([\d.]+,[\d.]+,[\d.]+,[\d.]+)\]",src[:src.index('const three')])}
T={k:list(map(float,v.split(','))) for k,v in re.findall(r"(\w+):\[([\d.]+,[\d.]+,[\d.]+,[\d.]+)\]",src[src.index('const three'):src.index('export function zone')])}
L={k:eval(v) for k,v in re.findall(r"(\w+):(\[\[[^a-zA-Z]*?\]\])",src[src.index('const landmarks'):src.index('export function areaAt')])}
L['NorthAtlantic']=[p for p in L['NorthAtlantic'] if p!=[145,237]]; L['SouthPacific']=[p for p in L['SouthPacific'] if p!=[367,376]]
W4='NorthAmerica SouthAmerica NorthPacific SouthPacific ArcticOcean NorthAtlantic SouthAtlantic Antarctica Australia IndianOcean'.split()
AR={'4':W4+'Europe Scandinavia NorthAsia SouthAsia Arabia WestAfrica EastAfrica'.split(),'3':W4+'Europe Asia Africa'.split()}
EXTRA={"4": {"NorthPacific": [[145, 237], [170, 250], [122, 222]], "NorthAtlantic": [[178, 235], [170, 226]], "NorthAmerica": [[212, 240]], "IndianOcean": [[20, 350], [12, 330]], "SouthPacific": [[75, 365], [112, 238], [130, 250]], "Antarctica": [[352, 392], [362, 375], [380, 360]], "Australia": [[32, 310], [28, 335]], "WestAfrica": [[502, 187], [545, 212], [575, 217], [520, 185]]}, "3": {"NorthPacific": [[145, 237], [170, 250], [122, 222]], "NorthAtlantic": [[178, 235], [170, 226]], "NorthAmerica": [[212, 240]], "IndianOcean": [[20, 350], [12, 330]], "SouthPacific": [[75, 365], [112, 238], [130, 250]], "Antarctica": [[352, 392], [362, 375], [380, 360]], "Australia": [[32, 310], [28, 335]]}}
for n in '43':
  im=cv2.cvtColor(np.array(Image.open('reference/tts-assets/images/'+{'4':'386_4_Player_Board_A','3':'385_3_Player_Board'}[n]+'.jpeg').convert('RGB').resize((1600,800),Image.LANCZOS)),cv2.COLOR_RGB2BGR); h,w=im.shape[:2]
  s=cv2.medianBlur(im,9)
  for _ in range(3): s=cv2.bilateralFilter(s,9,30,9)
  lab=cv2.cvtColor(s,cv2.COLOR_BGR2LAB).astype(np.float32)
  g=np.zeros((h,w),np.float32)
  for c,k in ((0,.6),(1,1.3),(2,1.3)):
    gx=cv2.Sobel(lab[...,c],cv2.CV_32F,1,0,ksize=5)/32; gy=cv2.Sobel(lab[...,c],cv2.CV_32F,0,1,ksize=5)/32; g+=k*np.hypot(gx,gy)
  g=np.clip(g*4,0,255).astype(np.uint8); lab8=cv2.cvtColor(s,cv2.COLOR_BGR2LAB)
  m=np.zeros((h,w),np.int32)
  for i,a in enumerate(AR[n],1):
    z=T.get(a) if n=='3' and a in T else Z[a]
    cv2.ellipse(m,(int(z[0]*2),int(z[1]*2)),(int(z[2]*1.3),int(z[3]*1.3)),0,0,360,i,-1)
    for x,y in [*L.get(a,[]),*EXTRA.get(n,{}).get(a,[])]: cv2.circle(m,(int(x*2),int(y*2)),7,i,-1)
  cv2.watershed(cv2.merge([g,g,g]),m)
  lb=m.copy(); lb[lb<0]=0
  # close the one pixel lines
  k=lb.astype(np.uint8); d=cv2.dilate(k,np.ones((3,3),np.uint8)); k[k==0]=d[k==0]
  # crumbs: any scrap smaller than a coin belongs to what surrounds it; and soften the saw teeth
  k=cv2.medianBlur(k,7)
  small=cv2.resize(k,(800,400),interpolation=cv2.INTER_NEAREST); cv2.imwrite('client/maps/areas-%sp.png'%n,small)
