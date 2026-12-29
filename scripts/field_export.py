"""Bake Poly Haven glTF geometry into the game's packed local mesh format.
blender -b -t 2 --python scripts/field_export.py -- directory_with_gltf_subfolders
"""
import bpy, struct, sys, math
from pathlib import Path
from mathutils import Vector
root=Path(sys.argv[-1])
out=Path("assets/field")
models=[('namaqualand_boulder_02','bluff',0,6000),('namaqualand_boulder_03','crag',0,6200),('namaqualand_rocks_01','shale',0,610),('namaqualand_rocks_01','scree',2,530),('shrub_02','brush',1,1150),('wild_rooibos_bush','thorn',0,1070),('grass_bermuda_01','grass',2,100),('grass_bermuda_01','seed',8,100)]
for folder,key,index,budget in models:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(root/folder/'main.gltf'))
 objects=sorted([o for o in bpy.context.scene.objects if o.type=='MESH'],key=lambda o:o.name)
 obj=objects[index]
 bpy.context.view_layer.objects.active=obj
 obj.select_set(True)
 mesh=obj.data
 if len(mesh.polygons)>budget:
  dec=obj.modifiers.new('Screen budget','DECIMATE')
  dec.ratio=budget/len(mesh.polygons)
  dec.use_collapse_triangulate=True
  bpy.ops.object.modifier_apply(modifier=dec.name)
 mesh.transform(obj.matrix_world)
 mesh.update()
 mesh.calc_loop_triangles()
 pos=[v.co for v in mesh.vertices]
 lo=Vector([min(p[i] for p in pos) for i in range(3)])
 hi=Vector([max(p[i] for p in pos) for i in range(3)])
 size=hi-lo
 center=(lo+hi)/2
 center.z=lo.z
 scale=max(size)
 vert={}
 data=bytearray()
 indices=[]
 uv=mesh.uv_layers.active.data
 for face in mesh.loop_triangles:
  for k in face.loops:
   vi=mesh.loops[k].vertex_index
   u,v=uv[k].uv
   q=(vi,round(u*16384),round(v*16384))
   if q not in vert:
    p=(pos[vi]-center)/scale
    n=mesh.vertices[vi].normal
    vert[q]=len(vert)
    data.extend(struct.pack('<hhhbbbBhh',*(round(f*32000) for f in (p.x,p.z,-p.y)),*(round(f*127) for f in (n.x,n.z,-n.y)),0,q[1],q[2]))
   indices.append(vert[q])
 header=struct.pack('<II',len(vert),len(indices))
 (out/(key+'.mesh')).write_bytes(header+data+struct.pack('<%dH'%len(indices),*indices))
 print('ASSET',key,len(vert),len(indices)//3,[round(x,3) for x in size],flush=True)
