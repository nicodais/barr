"""Validate exported vehicles using blender -b -t 2 --python-exit-code 1 --python scripts/check-vehicles.py"""
from pathlib import Path
import bpy, math
from mathutils import Vector
files=list(Path('out/vehicles').glob('*.glb'))
assert len(files)==4
for f in files:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(f.resolve()))
 bpy.context.view_layer.update()
 objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
 assert all(o.data.polygons for o in objects)
 # Blender defers decoding packed images. Force the referenced textures to load.
 images={n.image for mat in bpy.data.materials if mat.use_nodes for n in mat.node_tree.nodes if n.type=="TEX_IMAGE"}
 print("MAPS",f.name,[(im.name,tuple(im.size),im.has_data,im.packed_file is not None) for im in images],flush=True)
 assert images and all(im and im.size[0] and im.size[1] and len(im.pixels)>0 and im.packed_file for im in images)
 points=[o.matrix_world @ Vector(v) for o in objects for v in o.bound_box]
 assert all(math.isfinite(n) for p in points for n in p)
 length,width,height=[max(p[i] for p in points)-min(p[i] for p in points) for i in [1,0,2]]
 print('CHECKED',f.name,'meshes',len(objects),'textures',len(bpy.data.images),'size',*(round(v,3) for v in (length,width,height)),'clearance',round(min(p.z for p in points),4),flush=True)
 assert 1.95<length<5.7 and .5<width<2.6 and 1.32<height<2.6
 assert abs(min(p.z for p in points))<.10
