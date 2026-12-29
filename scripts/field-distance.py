"""Rebuild the small-screen rock meshes from the shipped scan data.
blender -b -t 2 -P scripts/field-distance.py [-- crag bluff]
The packed source splits some vertices at UV seams. Rejoin only for
decimation and keep UVs on loops to avoid tearing the texture at a seam.
"""
import bpy, struct, sys
from pathlib import Path

root = Path('assets/field')
vertex = struct.Struct('<hhhbbbBhh')

budgets = {'shale':108, 'scree':82, 'crag':824, 'bluff':856}
names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else budgets
for key in names:
    budget = budgets[key]
    data=(root/(key+'.mesh')).read_bytes()
    count, length=struct.unpack_from('<II',data)
    raw=[vertex.unpack_from(data,8+i*vertex.size) for i in range(count)]
    indices=struct.unpack_from('<%dH'%length,data,8+count*vertex.size)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh=bpy.data.meshes.new(key)
    xyz={}
    remap=[xyz.setdefault(v[:3],len(xyz)) for v in raw]
    triangles=[tuple(remap[i] for i in indices[k:k+3]) for k in range(0,length,3)]
    mesh.from_pydata([tuple(x/32000 for x in v) for v in xyz], [], triangles)
    uv=mesh.uv_layers.new(name='UVMap')
    for i,n in enumerate(indices):
        uv.data[i].uv=tuple(x/16384 for x in raw[n][-2:])
    mesh.update()
    obj=bpy.data.objects.new(key,mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    modifier=obj.modifiers.new('Distance','DECIMATE')
    modifier.ratio=budget/len(triangles)
    modifier.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    mesh.update()
    mesh.calc_loop_triangles()
    uv=mesh.uv_layers.active.data
    verts={}
    faces=[]
    for tri in mesh.loop_triangles:
        for i in tri.loops:
            p=mesh.vertices[mesh.loops[i].vertex_index]
            record=vertex.pack(*(round(x*32000) for x in p.co),
                               *(round(x*127) for x in p.normal),0,
                               *(round(x*16384) for x in uv[i].uv))
            faces.append(verts.setdefault(record,len(verts)))
    out=struct.pack('<II',len(verts),len(faces))+b''.join(verts)+struct.pack('<%dH'%len(faces),*faces)
    (root/(key+'-far.mesh')).write_bytes(out)
    print(key, len(verts),len(faces)//3,len(out))
