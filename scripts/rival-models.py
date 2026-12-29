"""Make three single-draw bodies for the gate sprint from our local GLB exports.
Run python3 scripts/garage.py, then
blender -b -t 2 --python-exit-code 1 --python scripts/rival-models.py
Keep the game coordinate basis (Y up, Z forward, origin at body pivot).
"""
from pathlib import Path
import math
import json
import struct
import bpy
import bmesh
from mathutils import Quaternion, Vector, Matrix


def load(path):
    glb = path.read_bytes()
    size = int.from_bytes(glb[12:16], 'little')
    doc = json.loads(glb[20:20+size])
    data = memoryview(glb)[28+size:]

    def attribute(idx):
        acc = doc['accessors'][idx]
        buf = doc['bufferViews'][acc['bufferView']]
        kind = {5123: 'H', 5125: 'I', 5126: 'f'}[acc['componentType']]
        count = {'SCALAR':1,'VEC3':3, 'VEC4':4}[acc['type']]
        typ = struct.Struct('<'+kind*count)
        start = buf.get('byteOffset',0) + acc.get('byteOffset',0)
        step = buf.get('byteStride',typ.size)
        return [typ.unpack_from(data,start+i*step) for i in range(acc['count'])]

    result = {}
    wheels = []
    buggy = 'Buggy' in path.name

    def visit(index, parent):
        node = doc['nodes'][index]
        name = node.get('name','')
        if name.startswith('Wheel '):
            wheels.append(node['translation'])
            return
        x,y,z,w = node.get('rotation',(0,0,0,1))
        matrix = parent @ Matrix.LocRotScale(Vector(node.get('translation',(0,0,0))),
            Quaternion((w,x,y,z)),Vector(node.get('scale',(1,1,1))))
        for child in node.get('children',[]):
            visit(child,matrix)
        if 'mesh' not in node:
            return
        for prim in doc['meshes'][node['mesh']]['primitives']:
            j = prim['material']
            m = doc['materials'][j]
            mname = m.get('name','')
            pbr = m.get('pbrMetallicRoughness',{})
            paint = mname=='Baked rally livery' or (buggy and j==2)
            base = pbr.get('baseColorFactor',(1,1,1,1))
            if 'graphics' in mname or 'tyre' in mname or 'caliper' in mname:
                continue
            kind=1 if paint else 2 if base[3]<.96 else 3 if base[0]>.35 and base[1]<.1 else 0
            # Preserve the actual lens geometry for emissive lighting.
            light=m.get("emissiveFactor")
            if light and light[0]>.1:
                kind=7 if light[1]>.25 else 8
            # Separate the cage, lights and trim during simplification. Keep
            # light strips and glass coherent even if the shell has fewer faces.
            group=kind if kind else 4 if max(base[:3])<.052 else 5 if 'Assembly' in mname else 6
            pos=attribute(prim['attributes']['POSITION'])
            col=attribute(prim['attributes']['COLOR_0']) if 'COLOR_0' in prim['attributes'] else None
            idx=[i for (i,) in attribute(prim['indices'])] if 'indices' in prim else range(len(pos))
            points, colors, faces=result.setdefault(group,([],[],[]))
            off=len(points)
            for i,p in enumerate(pos):
                xyz=matrix@Vector(p)
                points.append(tuple(xyz))
                c=col[i] if col else (1,1,1)
                rgb=tuple(c[k]*(base[k] if not paint else 1) for k in range(3))
                if paint and buggy: rgb=(c[0],)*3
                colors.append((*rgb,1))
            for j in range(0,len(idx),3):
                f=tuple(off+i for i in idx[j:j+3])
                # A separate instance of the same running wheel replaces
                # the complete tailgate spare before decimation.
                if mname.startswith('Shamal 27') and all(
                    points[k][2]<-2.417 and abs(points[k][0]+.034)<.454 and
                    abs(points[k][1]-.449)<.453 for k in f):
                    continue
                faces.append(f)
    for i in doc['nodes'][2]['children']:
        visit(i, Matrix.Identity(4))
    assert len(wheels)==4
    return result,wheels


def reduce_mesh(spec,budget):
    vertices,colors,faces=spec
    m=bpy.data.meshes.new('Coachwork')
    m.from_pydata(vertices,[],faces)
    color=m.color_attributes.new('Tone','FLOAT_COLOR','POINT')
    color.data.foreach_set('color',[v for c in colors for v in c])
    bm=bmesh.new()
    bm.from_mesh(m)
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.00035)
    bmesh.ops.dissolve_degenerate(bm,edges=bm.edges,dist=.0001)
    bm.to_mesh(m)
    bm.free()
    obj=bpy.data.objects.new('Compact vehicle',m)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    reduce=obj.modifiers.new('Target','DECIMATE')
    reduce.ratio=min(1,budget/max(1,len(m.polygons)))
    reduce.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=reduce.name)
    obj.select_set(False)
    m=obj.data
    m.calc_loop_triangles()
    return m


vtx=struct.Struct('<hhhbbbBBBB')
def pack(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    specs,wheels=load(path)
    buggy='Buggy' in path.name
    # Spend more faces on the buggy cage and the wagon's smooth roof.
    targets=(None,1300,510,277,2870,1550,1070,186,216) if buggy else (None,2360,742,294,2090,1290,1110,232,281)
    verts=[]
    indices=[]
    seen={}
    for group,spec in sorted(specs.items()):
        m=reduce_mesh(spec,targets[group])
        col=m.color_attributes['Tone'].data
        for tri in m.loop_triangles:
            for i in tri.vertices:
                v=m.vertices[i]
                p=v.co
                n=v.normal if v.normal.dot(tri.normal)>.805 else tri.normal
                if n.length<.1:n=Vector((0,1,0))
                rgb=col[i].color[:3]
                part=group if group<4 or group>6 else 0
                packed=vtx.pack(*[round(a*4096) for a in p],*[round(a*127) for a in n],
                    *[round(math.sqrt(max(0,min(a,1)))*255) for a in rgb],part)
                if packed not in seen:
                    seen[packed]=len(verts)
                    verts.append(packed)
                indices.append(seen[packed])
    print(path.name,len(verts),'vertices',len(indices)//3,'triangles',wheels,flush=True)
    assert 1000<len(verts)<56000 and 14000<len(indices)<44000
    return struct.pack('<HH12f',len(verts),len(indices),*[x for wheel in wheels for x in wheel])+b''.join(verts)+struct.pack('<%dH'%len(indices),*indices)


root=Path('out/vehicles')
data=b'RACE'+b''.join(pack(next(root.glob(key+'*.glb'))) for key in ('54','27','82'))
Path('assets/field/grid.mesh').write_bytes(data)
