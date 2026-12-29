# Splits long edges on vertex-lit meshes so baked light has enough samples. uv.blend -> uv2.blend
import bpy,bmesh
S='/tmp/claude-0/s/056346602208/scratchpad/';bpy.ops.wm.open_mainfile(filepath=S+'uv.blend');n0=n1=0
for o in bpy.data.objects:
    if o.type!='MESH' or o.name.startswith('lm_'):continue
    b=bmesh.new();b.from_mesh(o.data);n0+=len(b.verts);L=.3 if o.name in('vc_ext','vc_front') else .13
    for _ in range(5):
        e=[e for e in b.edges if e.calc_length()>L]
        if not e:break
        bmesh.ops.subdivide_edges(b,edges=e,cuts=1,use_grid_fill=True,smooth=0)
    bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>4]);b.to_mesh(o.data);n1+=len(b.verts);print('SUB',o.name,len(b.verts));b.free()
print('SUB total',n0,n1);bpy.ops.wm.save_as_mainfile(filepath=S+'uv2.blend')
