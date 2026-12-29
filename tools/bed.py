import numpy as np,json,sys
from scipy.optimize import least_squares
from ba import proj
D2=np.pi/180
# local: x=0 door wall inner face (east), window at x=-Rw, headboard wall z=0, room z<0
S0=dict(wb=1.92,lb=2.08,hh=1.12,fh=.5,aw=1.3,ah=.72,Hd=2.15,acw=.85,ach=.3,wh=2.1,wwd=.6,wwl=1.1)
def room(n): return {n+'be':-1.0,n+'ax':-1.35,n+'ay':1.45,n+'cx':-1.2,n+'cy':2.4,n+'w0':-1.8,n+'d0':-1.3,n+'rx':-3.3,n+'ry':2.75,n+'rz':-.3}
P=dict(S0);P.update(room('A'));P.update(room('B'));P['Ap']=.1
K=list(P)
def bed(n): return dict(HL=f'{n}be hh -.06',HR=f'{n}be-wb hh -.06',HLb=f'{n}be 0 -.06',FL=f'{n}be fh -lb',FLb=f'{n}be 0 -lb',FR=f'{n}be-wb fh -lb',FRb=f'{n}be-wb 0 -lb',
 aTL=f'{n}ax ay_ -.04',aTR=f'{n}ax-aw ay_ -.04',aBR=f'{n}ax-aw {n}ay -.04',aBL=f'{n}ax {n}ay -.04',cTL=f'{n}cx {n}cy+ach -.22',cTR=f'{n}cx-acw {n}cy+ach -.22',cBL=f'{n}cx {n}cy -.2',cBR=f'{n}cx-acw {n}cy -.2',R=f'{n}rx {n}ry {n}rz')
def G(n,l): 
    b=bed(n); return [(b[k].replace('ay_',f'{n}ay+ah') if k in b else k,u,v) for k,u,v in l]
O={
4:G('A',[('HL',262,1262),('HR',1045,1175),('HLb',325,1850),('FL',1050,2075),('FLb',1085,2495),('FR',1870,1622),('FRb',1865,1850),('aTL',365,598),('aTR',918,672),('aBR',933,1022),('aBL',412,1042),('cTL',60,85),('cTR',570,215),('cBL',45,310),('cBR',535,425),('R',1225,335)]),
32:G('A',[('HL',993,662),('HR',1850,733),('FL',155,1122),('FLb',180,1352),('aTL',1130,162),('aBL',1128,512),('aBR',1720,482),('0 Hd Ad1',658,337),('0 0 Ad1',678,918),('-wwd wh Aw1',378,237),('-Ap 0 0',745,900)]),
33:G('A',[('HR',612,1312),('aTR',540,745),('aBR',537,1130),('R',650,512)]),
31:G('B',[('HL',375,1195),('HR',1233,1157),('HLb',402,1770),('FL',735,2160),('FLb',750,2560),('aTL',497,548),('aTR',1105,620),('aBR',1105,1000),('aBL',522,998),('cTL',470,95),('cTR',933,200),('cBL',455,315),('cBR',905,397),('R',1530,165)]),
30:G('B',[('HL',1107,688),('FL',352,1150),('FLb',372,1378),('aTL',1222,217),('aBL',1222,552),('aTR',1850,42),('aBR',1828,530),('-wwd wh Bw0',273,182),('-wwd wh Bw0+wwl',752,260),('0 wh Bw0',212,237),('0 Hd Bd1',212,270),('0 0 Bd1',285,1145),('0 0 0',925,968)]),
35:G('B',[('HR',963,1107),('FL',848,1690),('FLb',865,1980),('aTL',365,595),('aTR',848,667),('aBR',857,977),('aBL',395,973),('cTL',355,225),('cTR',715,325),('cBL',330,400),('cBR',700,478),('-wwd wh Bw0',300,138),('-wwd .15 Bw0',420,1995),('R',1155,330)])}
P.update(Ad1=-.3,Aw1=-1.3,Bd1=-2.0,Bw0=-1.9);
for k in('Ad0','Aw0','Bd0'):P.pop(k,None)
for k in('Aw0','Ad0','Bd0'): pass
P={k:v for k,v in P.items() if k not in('Ad0',)};K=list(P)
guess={4:(-.3,1.5,-3.6,180+25),32:(-3.0,1.5,-2.6,180+42+0),33:(1.0,1.5,-.9,90),31:(-.7,1.5,-3.6,180+15),30:(-2.8,1.5,-2.4,180+50),35:(.4,1.5,-2.9,180-35)}
# yaw: 0=-z, + toward -x ; facing +z=180, facing +x=-90(270), facing -x=90
guess[4]=(-.3,1.5,-3.6,180-25);guess[31]=(-.7,1.5,-3.8,180-15);guess[32]=(-3.0,1.5,-2.6,180+40);guess[30]=(-2.8,1.5,-2.6,180+45);guess[35]=(.4,1.5,-2.9,180-40)
cams=sorted(O);n=len(K);x0=[P[k] for k in K]
for c in cams: g=guess[c];x0+=[g[0],g[1],g[2],g[3]*D2,-.1,0,1.]
x0=np.array(x0,float);port={4,33,31,35}
code={c:[tuple(compile(t,'e','eval') for t in s.split()) for s,u,v in O[c]] for c in cams};uv={c:np.array([[u,v] for s,u,v in O[c]],float) for c in cams}
def res(x,full=False):
    p={k:x[i] for i,k in enumerate(K)};r=[];out={}
    for i,c in enumerate(cams):
        X=np.array([[eval(t,{},p) for t in s] for s in code[c]],float);q=x[n+7*i:n+7*i+7]
        e=proj(X,q,*((1920,2560) if c in port else (1920,1440)))-uv[c];out[c]=e
        r.append((e/8).ravel());r.append([(q[6]-1)/.06,q[5]/.05,(q[1]-1.5)/.3])
    r.append([(p['wb']-1.91)/.02,(p['Hd']-2.17)/.05]);r.append((x[:n]-x0[:n])/2)
    return out if full else np.concatenate(r)
x=x0.copy();s=least_squares(lambda y:res(np.concatenate([x[:n],y])),x[n:],loss='soft_l1',x_scale='jac',max_nfev=300);x[n:]=s.x
x=least_squares(res,x,loss='soft_l1',x_scale='jac',max_nfev=400).x
print({k:round(float(x[i]),3) for i,k in enumerate(K)})
o=res(x,True)
for i,c in enumerate(cams):
    e=np.linalg.norm(o[c],axis=1);q=x[n+7*i:n+7*i+7];print(c,'med %.1f max %.0f'%(np.median(e),e.max()),np.round([*q[:3],*(q[3:6]/D2),q[6]],2),[(a[0],int(v)) for a,v in zip(O[c],e) if v>30])
json.dump(dict(p={k:float(x[i]) for i,k in enumerate(K)},cams={c:list(map(float,x[n+7*i:n+7*i+7])) for i,c in enumerate(cams)}),open(sys.argv[1],'w'))
