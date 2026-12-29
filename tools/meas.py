from rect import *
from scipy.optimize import least_squares
P={22,33,4,31,35};sz=lambda i:(1920,2560) if i in P else (1920,1440)
def on(i,u,v,ax,val,x0=(3,1,-2)):
    k=[j for j in range(3) if j!=ax]
    def X(s): a=[0,0,0];a[ax]=val;a[k[0]],a[k[1]]=s;return np.array([a],float)
    best=min((least_squares(lambda s:proj(X(s),np.array(cam[i]),*sz(i))[0]-[u,v],[a,b]) for a in(1,3,5) for b in(-3.5,-1,1.5)),key=lambda r:r.cost)
    return np.round(X(best.x)[0],2),round(best.cost,1)
def tri(obs):
    f=lambda x:np.concatenate([proj(x[None],np.array(cam[i]),*sz(i))[0]-[u,v] for i,u,v in obs]);r=least_squares(f,[2.5,1.5,-2.5],loss='soft_l1',f_scale=10);return np.round(r.x,2),round(float(np.abs(r.fun).mean()),1)
print('pit floor @E wall',on(6,1300,745,0,5.8),'E inner top',on(6,1765,570,1,0))
fl=on(6,1300,745,0,5.8)[0][1]
for n,u,v,y in(('step1 front',1215,945,fl),('step1 r',1340,910,fl+.2),('tableC',972,740,fl+.4),('tableL',800,745,fl+.4),('tableR',1143,725,fl+.4),('seatN front E',965,530,fl+.43),('seatcorner',590,833,fl+.43),('seatW front S',1510,1290,fl+.43)): print(n,on(6,u,v,1,y))
print('steps',[on(6,u,v,0,5.8) for u,v in((1330,695),(1460,660),(1600,620),(1725,650))])
for k,o in dict(p1=[(5,715,440),(16,820,520),(40,742,420),(22,1310,560)],p2=[(5,1018,465),(16,1187,540),(22,930,760)],p3=[(5,1267,470),(16,1550,540),(22,752,850)],fan=[(24,1000,195),(40,1312,298)],ceilp1=[(16,1190,20),(5,1019,-20)],p3top=[(5,1281,48),(16,1543,38)]).items(): print(k,tri(o))
print('pendant w',on(5,612,470,2,-1.85),on(5,820,470,2,-1.85),'top/bot',on(40,742,352,2,-1.9),on(40,742,478,2,-1.9))
print('shelves W',[on(16,900,v,0,.0)[0][1] for v in(530,632,745)],'front',[on(16,930,v,0,.3)[0] for v in(530,632,745)])
print('shelf ends',on(5,683,602,0,.3),on(5,1128,600,0,.3)); print('fridge',[on(16,u,v,0,.62)[0] for u,v in((637,835),(790,825))],'tall',on(16,890,780,0,.556))
print('switchN',on(5,1417,645,2,-4.32),'sockN',on(5,1656,1065,2,-4.32),'switchE',on(24,1455,556,0,6.02),'sockE',on(6,1476,325,0,6.02),'handle',on(24,1610,490,0,5.96),on(24,1600,705,0,5.96))
print('mull bigwin',on(40,1230,570,2,-4.32),'louvre rail',on(40,640,598,2,-4.32),'louvre bot',on(40,640,462,2,-4.32)); print('downlights',[on(16,u,v,1,3.25)[0] for u,v in((470,235),(824,185),(1407,210))],[on(24,u,v,1,3.25)[0] for u,v in((1342,35),(907,125))])
print('chairs',[on(5,u,v,1,0)[0] for u,v in((622,1388),(836,1332),(572,1265),(952,1303),(1125,1255),(1212,1236),(1360,1203),(1425,1186),(1560,1162))]); print('mats',[on(5,u,v,1,.777)[0] for u,v in((650,908),(922,880),(1133,861),(1315,842))]); print('soffit',on(24,918,182,1,3.0),on(1,700,250,0,5.7)); print('rug',[on(19,u,v,1,0)[0] for u,v in((300,1015),(470,1018),(290,1160),(65,1155))])
print('planter',[on(19,u,v,1,-.0)[0] for u,v in((480,795),(1318,785))],'plant',on(19,945,520,2,3.6)[0]); print('exterior: ground lawn',on(15,300,1100,0,10.9),'stairs base',on(15,800,1230,0,12.4))
