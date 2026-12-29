import numpy as np, json, sys
from scipy.optimize import least_squares
# x:+east(entry wall) y:up z:+pool ; z=0 slider interior plane, x=0 kitchen wall
P0=dict(W=6.5,D=4.6,H=3.2,Ho=2.5,zo=-1.1,Xc=2.0,dz0=-.2,dz1=-1.1,Hd=2.1,cf=.65,cbt=2.45,cbb=1.75,zf=-1.95,hc=.88,
 lx0=.8,lx1=1.4,lt=2.4,lb=0.05,ix0=1.6,ix1=2.4,iz=-1.3,hi=.9,px=3.6,pz=-1.4,bw=.25,bn=.12,
 tvx=.12,tz0=-3.2,tz1=-2.2,tb=.08,tt=.65,ez0=-3.7,ez1=-2.6,eb=1.5,et=2.3,bx0=4.2,bx1=5.7,bb=.45,bt=2.3,
 dzn=-1.2,dzs=-.2,Hf=2.3,sx0=.6,sx1=6.3,st=2.45,sp1=2.2,sp2=4.6,
 yc=-.25,co_n=1.0,ci_n=1.4,ci_s=2.9,co_s=3.2,cx0=1.0,ci_w=1.4,ci_e=6.2,yw=-.4,acx0=2.6,acx1=3.4,act=2.95,acb=2.65)
K=list(P0)
O={
5:[('0 H -D',1097,231),('0 Ho zo',390,335),('-Xc Hd dz0',85,470),('-Xc Hd dz1',315,478),('-Xc 0 dz0',100,902),('-Xc 0 dz1',332,888),
 ('cf cbt zo',403,356),('cf 0 zo',416,1031),('cf cbb zf',682,646),('cf hc -D',1155,738),('lx0 lt -D',1170,368),('lx1 lt -D',1303,328),
 ('ix0 hi iz',478,877),('ix1 hi iz',500,953),('ix1 hi -D',1468,848),('ix0 hi -D',1310,808),('ix1 0 iz',510,1292),('px 0 -D',1725,1208),
 ('acx0 act -D',1385,100),('acx0 acb -D',1395,205)],
24:[('W et ez0',955,312),('W et ez1',1192,290),('W eb ez0',955,500),('W eb ez1',1185,497),('W-tvx tt tz0',1107,714),('W-tvx tb tz0',1105,842),('W-tvx tt tz1',1322,728),('W-tvx tb tz1',1318,870),
 ('W Hf dzn',1570,267),('W 0 dzn',1538,893),('W Hf dzs',1915,235),('W 0 dzs',1908,938),('px 0 pz',1375,1177),('px+bw 0 pz-bw',1310,1118),('W 0 pz',1540,897),('W-bw 0 pz-bw',1475,905),
 ('bx1 bb -D',850,792),('bx0 bb -D',568,820),('ix1 hi iz',1163,910),('ix0 hi iz',862,1096),('ix1 0 iz',1157,1342)],
40:[('sx1 st 0',1882,20),('sx0 st 0',10,75),('sx0 0 0',28,980),('sx1 0 0',1893,953),('0 H -D',None,None),
 ('bx0 bt -D',1088,386),('bx1 bt -D',1376,378),('bx0 bb -D',1090,763),('bx1 bb -D',1375,762),('lx0 lt -D',574,395),('lx1 lt -D',727,395),
 ('ix0 hi iz',617,688),('ix1 hi iz',835,683),('ix0 0 iz',620,876),('ix1 0 iz',838,873),('px 0 pz',1035,875),('px 0 -D',1018,797),
 ('acx0 act -D',820,284),('acx1 act -D',985,282),('acx0 acb -D',822,348),('acx1 acb -D',985,345),
 ('W et ez1',1582,310),('W eb ez1',1582,490),('W-tvx tt tz0',1511,690),('W-tvx tt tz1',1610,694),('sp1 0 0',550,965),('sp2 0 0',1280,950),('sp1 st 0',527,68),('sp2 st 0',1272,45)],
6:[('W 0 pz',1890,535),('W-bw 0 pz-bw',1765,570),('W 0 -D',783,315),('W-tvx tt tz0',1050,150),('W-tvx tt tz1',1461,195),('W-tvx tb tz0',1046,376),('W-tvx tb tz1',1411,445),('bx1 bb -D',655,312),('bx0 bb -D',28,578)],
16:[('0 H -D',1408,337),('0 H 0',352,284),('0 Ho zo',632,480),('-Xc Hd dz0',475,638),('-Xc 0 dz0',460,1032),('cf cbt zo',635,492),('cf cbb zf',890,778),('cf hc -D',1480,918),
 ('ix0 hi iz',588,993),('ix1 hi iz',482,1058),('ix1 hi -D',1888,1072),('lx0 lt -D',1490,465),('lx1 lt -D',1630,388),('sx0 st 0',288,445),('sx0 0 0',235,1162)],
19:[('sx1 st 0',115,110),('sx1 0 0',185,985),('px 0 pz',903,1183),('px+bw 0 pz-bw',780,1240),
 ('ci_e yc ci_s',510,828),('ci_w yc ci_s',1275,828),('ci_e yc ci_n',345,928),('W yc co_n',240,952),('ix1 hi iz',1333,840)],
1:[('W Hf dzn',335,415),('W 0 dzn',370,1010),('W Hf dzs',585,500),('W 0 dzs',603,952),('sx1 0 0',702,962),('W 0 pz',368,1012),
 ('ix1 hi iz',1060,952),('ix0 hi iz',1469,1018),('ci_e yc ci_s',1015,885),('ci_w yc ci_s',1783,980),('ci_w yc ci_n',1728,1100),('cx0 yc co_n',1825,1157),('cx0 yc co_s',1870,975)],
10:[('W 0 0',408,872),('W Hf dzs',345,257),('W 0 dzs',382,850),('W yc co_n',640,866),('ci_e yc ci_n',728,878),('ci_e yc ci_s',1055,826),('ci_w yc ci_s',1908,1120),('ci_w yc ci_n',1498,1350),('sx1 0 0',440,872)],
0:[('sx0 st 0',540,213),('sx0 0 0',560,868),('sp1 0 0',870,893),('0 H -D',988,290),('lx0 lt -D',1070,380),('lx1 lt -D',1200,373),('ix0 hi iz',1010,660),('ix1 hi iz',1195,657),('ix0 0 iz',1010,825),('ix1 0 iz',1195,838),
 ('acx0 act -D',1292,255),('acx1 act -D',1472,228),('acx0 acb -D',1296,320),('acx1 acb -D',1472,298),('cx0 yc co_n',578,968),('ci_w yc ci_n',575,1008),('px 0 pz',1390,862),('bx0 bt -D',1592,325),('bx0 bb -D',1590,747),('cf hc -D',1065,626)],
12:[('sx0 st 0',178,58),('sx0 0 0',225,802),('sx1 0 0',1885,932),('sp1 0 0',608,822),('0 H -D',690,188),('lx0 lt -D',785,300),('lx1 lt -D',913,297),('ix0 hi iz',727,580),('ix1 hi iz',915,583),('ix0 0 iz',727,747),('ix1 0 iz',915,755),
 ('acx0 act -D',1002,182),('acx1 act -D',1167,170),('bx0 bt -D',1275,272),('bx1 bt -D',1602,255),('bx0 bb -D',1255,668),('bx1 bb -D',1570,678),('px 0 pz',1085,773),('px 0 -D',1158,695),('ci_w yc ci_n',250,990),('W et ez1',1805,185)],
22:[('lx1 lt -D',450,555),('lx1 lb -D',483,1780),('bx0 bb -D',1385,1590),('bx1 bb -D',1880,1530),('bx1 bt -D',1893,708),('ix0 hi -D',487,1445),('ix1 hi -D',880,1412),('ix0 hi iz',1140,2392),('acx0 act -D',800,262),('acx0 acb -D',775,470)],
39:[('bx0 bt -D',357,118),('bx1 bt -D',668,192),('bx0 bb -D',375,568),('bx1 bb -D',673,578),('W et ez0',768,200),('W eb ez0',770,348),('sx1 0 0',1275,600),('ix1 hi iz',215,332),('ci_e yc ci_n',1588,650),('W-tvx tt tz0',822,496)]}
port={22}
import re
def ev(s,p): return eval(s,{},p)
cams=sorted(O)
guess={5:(5.2,1.6,-1.2,120),24:(.9,1.6,-.9,-45+0),40:(3.2,1.5,4,0),6:(3,1.6,-1.4,-50),16:(4.6,1.4,-2.,95),19:(4.2,1.5,-3.8,170),1:(1.0,1.6,-3.2,-140),10:(2.6,1.6,-.6,-115),0:(1.8,1.3,3.6,-18),12:(2.5,1.3,3.7,-10),22:(1.6,1.6,-.6,-20),39:(3,.1,2.6,-25)}
D2=np.pi/180
def proj(X,c,W,H):
    # yaw 0 looks -z, positive yaw turns left (toward -x)
    x,y,z,yaw,pit,rol,f=c; d=X-np.array([x,y,z])
    cy,sy=np.cos(yaw),np.sin(yaw); cp,sp=np.cos(pit),np.sin(pit); cr,sr=np.cos(rol),np.sin(rol)
    Ry=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]);Rx=np.array([[1,0,0],[0,cp,-sp],[0,sp,cp]]);Rz=np.array([[cr,-sr,0],[sr,cr,0],[0,0,1]])
    q=d@(Ry@Rx@Rz); w=-q[:,2]; w=np.where(w<.05,.05+0*w,w)
    F=f*1331*(4/3 if H>W else 1)
    return np.stack([W/2+F*q[:,0]/w,H/2-F*q[:,1]/w],1)
if __name__=='__main__':
    code={c:[tuple(compile(t,'e','eval') for t in s.split()) for s,u,v in O[c] if u is not None] for c in cams}
    uv={c:np.array([[u,v] for s,u,v in O[c] if u is not None],float) for c in cams}
    n=len(K)
    x0=[P0[k] for k in K]
    for c in cams:
        g=guess[c]; x0+= [g[0],g[1],g[2],g[3]*D2,-.1,0,1.0]
    x0=np.array(x0,float)
    def res(x,full=False):
        p={k:x[i] for i,k in enumerate(K)}; r=[]; out={}
        for i,c in enumerate(cams):
            X=np.array([[eval(t,{},p) for t in s] for s in code[c]],float)
            wh=(1920,2560) if c in port else (1920,1440)
            e=proj(X,x[n+7*i:n+7*i+7],*wh)-uv[c]; out[c]=e; r.append((e/8).ravel()); r.append([(x[n+7*i+6]-1)/.08 if c not in (16,) else (x[n+7*i+6]-.8)/.4, x[n+7*i+5]/.05])
        r.append([((p['tz1']-p['tz0'])-.96)/.004,((p['tt']-p['tb'])-.56)/.01,(p['hi']-.9)/.05])
        r.append((x[:n]-x0[:n])/3)
        return out if full else np.concatenate(r)
    # stage 1 camera only
    x=x0.copy()
    f1=lambda y:res(np.concatenate([x[:n],y])); s=least_squares(f1,x[n:],loss='soft_l1',x_scale='jac',max_nfev=200); x[n:]=s.x
    s=least_squares(res,x,loss='soft_l1',x_scale='jac',max_nfev=300); x=s.x
    o=res(x,True)
    p={k:round(float(x[i]),3) for i,k in enumerate(K)}; print(p)
    for i,c in enumerate(cams):
        e=np.linalg.norm(o[c],axis=1); cc=x[n+7*i:n+7*i+7]
        bad=[(O2[0],int(v)) for O2,v in zip([q for q in O[c] if q[1] is not None],e) if v>30]
        print(c,'med px %.1f max %.0f'%(np.median(e),e.max()),np.round([*cc[:3],*(cc[3:6]/D2),cc[6]],2),bad)
    json.dump(dict(p=p,cams={c:list(map(float,x[n+7*i:n+7*i+7])) for i,c in enumerate(cams)}),open(sys.argv[1],'w'))
