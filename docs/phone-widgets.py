"""Puts the widgets, as the phone tests draw them, on three plain phones. From the project folder, after ./gradlew :app:testDebugUnitTest in phone/:
  python3 docs/phone-widgets.py phone/build/shots phone/app/src/main/res/font/rethink_sans.ttf docs/phone-widgets.png"""
import sys
from PIL import Image,ImageDraw,ImageFont
S,FONT,OUT=sys.argv[1:4]
W,H=720,1500; font=lambda n,w='SemiBold': (lambda f:(f.set_variation_by_axes([600 if w=='SemiBold' else 450]),f)[1])(ImageFont.truetype(FONT,n))
def wall(a,b):
    g=Image.new('RGB',(1,H)); [g.putpixel((0,y),tuple(int(a[i]+(b[i]-a[i])*y/H) for i in range(3))) for y in range(H)]; return g.resize((W,H))
def rounded(i,r):
    m=Image.new('L',(i.width*3,i.height*3)); ImageDraw.Draw(m).rounded_rectangle((0,0,m.width-1,m.height-1),r*3,fill=255); return m.resize(i.size,Image.LANCZOS)
def w(n):
    i=Image.open(f'{S}/w-{n}.png').convert('RGBA'); return i
def phone(rows,a,b):
    s=wall(a,b); d=ImageDraw.Draw(s); d.text((44,26),'8:35',font=font(26),fill='white'); d.rounded_rectangle((W-92,32,W-48,54),6,outline='white',width=3); d.rectangle((W-87,37,W-60,49),fill='white'); d.ellipse((W/2-13,24,W/2+13,50),fill='#0d2325')
    tall=sum(max(w(n).height for n in r) for r in rows); gap=min(40,(H-110-60-tall)/max(1,len(rows)-1)); y=110+max(0,(H-170-tall-gap*(len(rows)-1))/2)
    for r in rows:
        im=[w(n) for n in r]; h=max(i.height for i in im); free=W-sum(i.width for i in im); x=30 if len(im)>1 else free/2; step=(free-60)/max(1,len(im)-1)
        for n,i in zip(r,im):
            m=rounded(i,46) if n=='day' else i.getchannel('A'); s.paste(i.convert('RGB'),(int(x),int(y+(h-i.height)/2)),m); x+=i.width+step
        y+=h+gap
    d.rounded_rectangle((W/2-90,H-22,W/2+90,H-15),4,fill='white')
    f=Image.new('RGBA',(W+36,H+36),(0,0,0,0)); body=Image.new('RGB',f.size,'#0d2325'); f.paste(body,(0,0),rounded(body,92)); f.paste(s,(18,18),rounded(s,76)); return f
P=[phone([['day'],['large'],['small','help'],['list']],(37,104,109),(20,58,64)),phone([['body','streak'],['organs'],['now'],['numbers'],['feel']],(75,120,122),(28,72,78)),phone([['month'],['next','steps'],['visit','ring'][:1],['habits']][:3]+[['small','ring']],(196,128,110),(120,62,62))]
c=Image.new('RGBA',(3*(W+36)+2*60,H+36),(0,0,0,0))
for k,p in enumerate(P): c.paste(p,(k*(W+96),0),p)
c=c.resize((1500,round(c.height*1500/c.width)),Image.LANCZOS); c.save(OUT,optimize=True); print(c.size)
