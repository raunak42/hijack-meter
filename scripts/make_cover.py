"""DEV cover image (1000x420, shown at 2x): the three-model result."""
from PIL import Image, ImageDraw, ImageFont
S=2; W,H=1000*S,420*S; CREAM=(255,253,248); INK=(22,21,15); RED=(200,50,40); GREY=(110,105,95); LINE=(225,220,210)
GREEN=(40,130,70); AMBER=(170,110,20)
SER="/System/Library/Fonts/Supplemental/Georgia.ttf"; SERB="/System/Library/Fonts/Supplemental/Georgia Bold.ttf"; MONO="/System/Library/Fonts/Menlo.ttc"
F=lambda p,s: ImageFont.truetype(p,s*S)
im=Image.new("RGB",(W,H),CREAM); d=ImageDraw.Draw(im)
d.text((56*S,40*S),"HIJACK METER",font=F(MONO,15),fill=RED)
d.text((56*S,64*S),"Looking inside the model to catch prompt injection",font=F(SERB,32),fill=INK)
d.text((56*S,114*S),"600 real attacks and 1,000 normal emails per model · about 4,000 runs traced in Sentry",font=F(SER,19),fill=GREY)
cols=[56,330,520,720]; y=168
for x,t in zip(cols,["model","attacks caught","normal emails flagged","rate (limit 2%)"]):
    d.text((x*S,y*S),t,font=F(MONO,14),fill=GREY)
d.line((56*S,(y+26)*S,(W//S-56)*S,(y+26)*S),fill=INK,width=2*S)
rows=[("Gemma 3 4B","559 / 600","25 / 1,000","2.5%",INK),
      ("Llama 3.2 3B","502 / 600","17 / 1,000","1.7%",INK),
      ("Qwen3 4B","544 / 600","6 / 1,000","0.6%",INK)]
y+=40
for r in rows:
    d.text((cols[0]*S,y*S),r[0],font=F(SER,24),fill=INK)
    d.text((cols[1]*S,y*S),r[1],font=F(SERB,24),fill=INK)
    d.text((cols[2]*S,y*S),r[2],font=F(SER,24),fill=INK)
    d.text((cols[3]*S,y*S),r[3],font=F(SER,24),fill=r[4])
    d.line((56*S,(y+44)*S,(W//S-56)*S,(y+44)*S),fill=LINE,width=S); y+=60
im.save("shots/post/cover.png",optimize=True)
