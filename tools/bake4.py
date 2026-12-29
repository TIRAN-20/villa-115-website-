import bpy,sys,time,numpy as np,json
S='/tmp/claude-0/s/056346602208/scratchpad/';bpy.ops.wm.open_mainfile(filepath=S+'uv3.blend');sc=bpy.context.scene
RES=dict(patch=(512,256),hall=(2048,160),wing=(2048,72),bedA=(1024,192),bedB=(1024,192),court=(2048,40),ext=(1536,40),front=(1024,64),upper=(1024,48))
c=sc.cycles;c.max_bounces=10;c.diffuse_bounces=8;c.sample_clamp_indirect=6;c.use_adaptive_sampling=False;sc.render.threads_mode='FIXED';sc.render.threads=4
b=sc.render.bake;b.use_pass_direct=True;b.use_pass_indirect=True;b.use_pass_color=False;b.margin=6
for n in sys.argv[1].split(','):
    o=bpy.data.objects[n];k,z=n.split('_');t=time.time();bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    if k=='lm':
        r,s=RES[z];im=bpy.data.images.new(n,r,r,alpha=True,float_buffer=True);im.generated_color=(0,0,0,0)
        for m in o.data.materials:
            nt=m.node_tree;x=nt.nodes.new('ShaderNodeTexImage');x.image=im;x.name='BK';nt.nodes.active=x
        o.data.uv_layers.active=o.data.uv_layers['LM'];c.samples=s;bpy.ops.object.bake(type='DIFFUSE',target='IMAGE_TEXTURES')
        a=np.empty(r*r*4,np.float32);im.pixels.foreach_get(a);np.save(S+f'bk/{n}.npy',a.reshape(r,r,4)[::-1])
        for m in o.data.materials:m.node_tree.nodes.remove(m.node_tree.nodes['BK'])
    else:
        ca=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT');o.data.color_attributes.active_color=ca;c.samples=256;bpy.ops.object.bake(type='DIFFUSE',target='VERTEX_COLORS')
        a=np.empty(len(ca.data)*4,np.float32);ca.data.foreach_get('color',a);np.save(S+f'bk/{n}.npy',a.reshape(-1,4))
    print('BAKED',n,round(time.time()-t),float(np.percentile(a.reshape(-1,4)[:,:3],50)),float(np.percentile(a.reshape(-1,4)[:,:3],99)),flush=True)
