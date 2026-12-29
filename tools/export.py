# Exports uv.blend to GLB with baked vertex irradiance. Usage: export.py [out.glb]
import bpy,json,os,numpy as np,sys
S='/tmp/claude-0/s/056346602208/scratchpad/';bpy.ops.wm.open_mainfile(filepath=S+'uv3.blend');meta={}
sel=[]
for o in bpy.data.objects:
    if o.type!='MESH':continue
    sel.append(o)
    if not o.name.startswith('lm_'):
        n=len(o.data.vertices);f=S+f'bk2/{o.name}.npy';a=np.load(f) if os.path.exists(f) else np.full((n,4),.2,np.float32)
        assert len(a)==n,(o.name,len(a),n)
        # vertices buried inside a neighbouring solid bake black: pull light in from visible neighbours
        me=o.data;e=np.empty(len(me.edges)*2,np.int32);me.edges.foreach_get('vertices',e);e=e.reshape(-1,2);L=a[:,:3].mean(1);c=a[:,:3].copy();ok=np.ones(n,bool)
        for _ in range(3):
            mx=np.zeros(n);np.maximum.at(mx,e[:,0],np.where(ok,L,0)[e[:,1]]);np.maximum.at(mx,e[:,1],np.where(ok,L,0)[e[:,0]]);ok&=~(L<.22*mx)
        ok&=L>.0012;bad0=(~ok).mean()
        for _ in range(40):
            w=np.zeros(n);t=np.zeros((n,3))
            for i,j in((0,1),(1,0)):np.add.at(w,e[:,i],ok[e[:,j]]);np.add.at(t,e[:,i],c[e[:,j]]*ok[e[:,j],None])
            q=~ok&(w>0)
            if not q.any():break
            c[q]=t[q]/w[q,None];ok|=q
        # weld samples at coincident points facing the same way, then smooth Monte Carlo noise within smooth patches
        p=np.empty(n*3,np.float32);me.vertices.foreach_get('co',p);p=p.reshape(-1,3);nn=np.empty(n*3,np.float32);me.vertices.foreach_get('normal',nn);nn=nn.reshape(-1,3)
        key=np.concatenate([np.round(p/.002),np.round(nn*3)],1).astype(np.int64);_,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.ravel()
        def weld(c):
            k=inv.max()+1;w=np.bincount(inv,minlength=k);return np.stack([np.bincount(inv,c[:,i],k)/w for i in range(3)],1)[inv]
        c=weld(c);wt=np.clip((nn[e[:,0]]*nn[e[:,1]]).sum(1),0,1)**6
        for _ in range(0 if o.name in('vc_front','door_hall') else 5):
            t=c.copy();w=np.ones(n);np.add.at(t,e[:,0],c[e[:,1]]*wt[:,None]);np.add.at(t,e[:,1],c[e[:,0]]*wt[:,None]);np.add.at(w,e[:,0],wt);np.add.at(w,e[:,1],wt);c=weld(t/w[:,None])
        print('FIX',o.name,'%.3f'%bad0,'left',(~ok).sum());a=np.concatenate([c,a[:,3:]],1)
        s=float(np.percentile(a[:,:3],99.8));a=np.clip(a/s,0,1).astype(np.float32);a[:,3]=1;meta[o.name]=s
        ca=o.data.color_attributes.get('Col') or o.data.color_attributes.new('Col','FLOAT_COLOR','POINT');ca.data.foreach_set('color',a.ravel());o.data.color_attributes.active_color=ca
        o.data.color_attributes.render_color_index=o.data.color_attributes.active_color_index
for i in bpy.data.images:
    if i.source=='FILE':i.reload()
sm=bpy.data.materials['sheer'];nt=sm.node_tree;ou=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0];nt.links.new(nt.nodes['Principled BSDF'].outputs[0],ou.inputs[0])
bpy.ops.object.select_all(action='DESELECT')
for o in sel:o.select_set(True)
out=sys.argv[1] if len(sys.argv)>1 else S+'out/villa.glb';os.makedirs(os.path.dirname(out),exist_ok=True)
kw=dict(filepath=out,export_format='GLB',use_selection=True,export_yup=True,export_apply=False,export_normals=True,export_tangents=False,export_image_format='WEBP',export_image_quality=86,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_animations=False,export_lights=False,export_cameras=False)
bpy.ops.export_scene.gltf(**kw)
json.dump(meta,open(S+'out/vc.json','w'));print('EXPORTED',os.path.getsize(out)/1e6,meta)
