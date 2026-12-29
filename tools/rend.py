import bpy,json,math,sys
from mathutils import Matrix
S='/tmp/claude-0/s/056346602208/scratchpad/';bpy.ops.wm.open_mainfile(filepath=S+'villa.blend');sc=bpy.context.scene
cams=json.load(open(S+'sol.json'))['cams'];ex=json.load(open(S+'extc.json'));bd=json.load(open(S+'bed.json'))['cams']
B=(-2.68,3.25);A=(-2.68,-1.13)
for k,v in ex.items():cams[k]=v
for k,v in bd.items():o=A if k in('4','32','33') else B;cams[k]=[v[0]+o[0],v[1],v[2]+o[1],*v[3:]]
json.dump(cams,open(S+'allcams.json','w'))
if __name__=='__main__':
    sc.cycles.samples=int(sys.argv[2]) if len(sys.argv)>2 else 40;sc.cycles.use_denoising=True;sc.view_settings.view_transform='AgX';sc.cycles.max_bounces=6
    for k in sys.argv[1].split(','):
        x,y,z,yw,p,r,f=cams[k];c=bpy.data.cameras.new('c');o=bpy.data.objects.new('c',c);sc.collection.objects.link(o)
        R=Matrix.Rotation(yw,4,'Y')@Matrix.Rotation(p,4,'X')@Matrix.Rotation(r,4,'Z');o.matrix_world=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))@Matrix.Translation((x,y,z))@R
        port=k in('22','33','4','31','35');w,h=(480,640) if port else(640,480);sc.render.resolution_x=w;sc.render.resolution_y=h;c.sensor_fit='HORIZONTAL';c.sensor_width=36;c.lens=36*f*(1331*4/3 if port else 1331)/1920;c.clip_start=.05
        sc.camera=o;ext=k in('15','28');sc.view_settings.exposure=-.3 if ext else .9 if k in('0','10','12','40','39') else 1.6;sc.render.filepath=S+f'rd/{k}.png';bpy.ops.render.render(write_still=True)
