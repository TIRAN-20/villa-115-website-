import bpy,math
S='/tmp/claude-0/s/056346602208/scratchpad/';bpy.ops.wm.open_mainfile(filepath=S+'villa.blend')
for o in bpy.data.objects:
    if o.name.startswith('lm_'):
        bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;me=o.data;l=me.uv_layers.new(name='LM');me.uv_layers.active=l;l.active_render=False
        bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=1e-5) if o.name!='lm_upper' else None;bpy.ops.uv.smart_project(angle_limit=math.radians(50),island_margin=.0015,area_weight=0,correct_aspect=False,scale_to_bounds=False);bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.average_islands_scale();bpy.ops.uv.pack_islands(rotate=True,margin=.0025,margin_method='ADD');bpy.ops.object.mode_set(mode='OBJECT')
        l=me.uv_layers['LM'];import numpy as np;u=np.empty(len(l.data)*2,np.float32);l.data.foreach_get('uv',u);u=u.reshape(-1,2);A=sum(abs(sum(u[p.loop_start+i][0]*u[p.loop_start+(i+1)%p.loop_total][1]-u[p.loop_start+(i+1)%p.loop_total][0]*u[p.loop_start+i][1] for i in range(p.loop_total)))/2 for p in me.polygons);print('UV',o.name,'fill %.2f'%A,'px/m@2k %.0f'%(2048*math.sqrt(A/sum(p.area for p in me.polygons))),u.min(),u.max())
bpy.ops.wm.save_as_mainfile(filepath=S+'uv.blend')
