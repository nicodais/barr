"""Create low-poly time trial ghosts from scripts/garage.py's four exports.
Run with blender -b -t 2 --python-exit-code 1 --python scripts/pacers.py.
Coordinates stay in the vehicle frame, with Y up and +Z forward.
"""
from pathlib import Path


import bpy, struct

def process(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    bpy.context.view_layer.update()
    primary=next(o for o in bpy.data.objects if o.parent is None)
    inv=primary.matrix_world.inverted_safe()
    parts=[o for o in bpy.data.objects if o.type=='MESH' and len(o.data.polygons)]
    verts=[]
    polygons=[]
    small='Bike' in path.stem
    for o in parts:
        if max(o.dimensions)<.06: continue
        transform=inv@o.matrix_world
        start=len(verts)
        verts.extend(transform@v.co for v in o.data.vertices)
        polygons.extend([start+i for i in f.vertices] for f in o.data.polygons)
    mesh=bpy.data.meshes.new('Pacer')
    mesh.from_pydata(verts,[],polygons)
    mesh.update()
    model=bpy.data.objects.new('Ghost',mesh)
    bpy.context.collection.objects.link(model)
    bpy.context.view_layer.objects.active=model
    model.select_set(True)
    mesh.remesh_voxel_size=.033 if small else .049
    mesh.use_remesh_preserve_volume=False
    bpy.ops.object.voxel_remesh()
    smooth=model.modifiers.new('Shell','SMOOTH')
    smooth.factor=.73
    smooth.iterations=2
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    mesh=model.data
    keep=3450 if small else 4700
    reduce=model.modifiers.new('Target','DECIMATE')
    reduce.ratio=min(1,keep/(2*len(mesh.polygons)))
    reduce.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=reduce.name)
    mesh=model.data
    mesh.calc_loop_triangles()
    count=len(mesh.vertices)
    assert 1000<count<7000 and len(mesh.loop_triangles)<10000
    dst=bytearray(struct.pack('<HH',count,len(mesh.loop_triangles)))
    def pos(v):
        return v.x,v.z,-v.y
    for v in mesh.vertices:
        x,y,z=pos(v.co)
        nx,ny,nz=pos(v.normal)
        assert abs(x)<1.8 and abs(z)<3.6 and -1.5<y<2.5,(x,y,z)
        # Differentiated rims and glass, with a pale top. A single material
        # is used for the entire translucent silhouette.
        light=.27+.38*max(0.,ny)+.18*abs(nx)+.12*max(0.,nz)
        if y<-.34: light*=.7
        if y>.33 and ny<.32: light*=.65
        dst.extend(struct.pack('<hhhH',round(x*4096),round(y*4096),round(z*4096),round(65535*light)))
    for f in mesh.loop_triangles:
        dst.extend(struct.pack('<HHH',*f.vertices))
    print('Processed',path,count,len(mesh.loop_triangles),len(dst),flush=True)
    return dst

out=Path('assets/field/pacers.mesh')
data=bytearray()
for tag in ['27','54','82','11']:
    item=process(next(Path('out/vehicles').glob(tag+'-*.glb')))
    data.extend(item)
out.write_bytes(data)
