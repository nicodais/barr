"""Build closed sandstone blocks from the four packed CC0 rock scans.
Run from the repo root with blender -b -t 2 --python-exit-code 1 -P scripts/talus.py
The scan decimator separated UV islands, leaving hundreds of open edges.
Project a closed ellipsoid onto each scan, then cut its upper beds and bake
cavity shading. The original samples stay intact for contacts and gravel.
"""
from pathlib import Path
import struct
from math import sin, cos
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = Path("assets/field")
bpy.ops.wm.read_factory_settings(use_empty=True)


def skin(key):
    data = (root / (key + ".mesh")).read_bytes()
    count, length = struct.unpack_from("<II", data)
    pts = [Vector(struct.unpack_from("<hhh", data, 8 + i * 14)) / 32000
           for i in range(count)]
    tris = list(struct.iter_unpack("<HHH", data[8 + count * 14:]))
    tree = BVHTree.FromPolygons(pts, tris, all_triangles=True)
    half = Vector([max(row) for row in zip(*pts)])
    half.y *= 0.5
    center = Vector((0, 0.115 if key == "bluff" else half.y, 0))
    shell = bmesh.new()
    bmesh.ops.create_icosphere(shell, subdivisions=5, radius=1)
    for v in shell.verts:
        ray = Vector([x * y for x, y in zip(v.co, half)])
        p, _, _, _ = tree.ray_cast(center + ray * 2, -ray, ray.length * 2)
        if p is None:
            # Seal a missing triangle at a UV seam without changing the
            # direction of the ray or duplicating a vertex from its edge.
            p = center + ray
            for _ in range(3):
                p = center + (tree.find_nearest(p)[0] - center).project(ray)
        v.co = p
    bmesh.ops.smooth_vert(shell, verts=list(shell.verts), factor=0.56,
                          use_axis_x=True, use_axis_y=True, use_axis_z=True)
    for v in shell.verts:
        x, y, z = v.co
        # Intersect the old pointed shale with two inclined bedding planes.
        # The underside and lower flanks remain in the original contact zone.
        if key == "shale":
            cap = min(0.557 + x * 0.19 - z * 0.07, 0.545 - x * 0.11 + z * 0.21)
            y = min(y, cap + 0.008 * sin(x * 31 + z * 9) + 0.006 * cos(z * 28))
        # Erode weak seams in short runs across the windward face.
        bed = (y + 0.094 * z + 0.021 * x) * 52
        r = 1 + (0.016 * sin(bed) - 0.037 * max(0, cos(bed + x)) ** 6)
        v.co = (x * r, y, z * r)
    mesh = bpy.data.meshes.new(key)
    shell.to_mesh(mesh)
    shell.free()
    obj = bpy.data.objects.new(key, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    return obj


def export(obj, budget):
    mod = obj.modifiers.new("Screen detail", "DECIMATE")
    mod.ratio = budget / len(obj.data.polygons)
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mesh = obj.data
    mesh.update()
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices],
                                [list(p.vertices) for p in mesh.polygons],
                                all_triangles=True)
    mesh.calc_loop_triangles()
    n = len(mesh.vertices)
    length = len(mesh.loop_triangles) * 3
    assert length == (2 * n - 4) * 3
    out = bytearray(struct.pack("<HH", n, length))
    for v in mesh.vertices:
        x, y, z = v.co
        # A short normal-cone visibility integral gives recesses and the
        # undersides of broken shelves a darker value in both renderers.
        normal = v.normal
        tangent = normal.orthogonal().normalized()
        bitangent = normal.cross(tangent)
        cover = 0
        for i in range(16):
            direction = (tangent * cos(i * 2.4) + bitangent * sin(i * 2.4)
                         + normal * (0.085 + (i % 4) * 0.16))
            hit = tree.ray_cast(v.co + normal * 0.002, direction, 0.18)[-1]
            if hit is not None:
                cover += (1 - hit / 0.18) / 16
        bed = (y + 0.094 * z + 0.021 * x) * 52
        vein = 0.94 + 0.052 * sin(bed) - 0.11 * max(0, cos(bed + x)) ** 4
        occlusion = (1 - 0.85 * cover) * (1 - 0.27 * max(0, -normal.y))
        foot = max(0, min(1, (0.29 - y) * 6))
        tint = vein * occlusion * (1 - 0.46 * foot ** 2)
        out.extend(struct.pack("<hhhbbbB", *(round(a * 32000) for a in v.co),
                               *(round(a * 127) for a in normal), round(tint * 255)))
    for tri in mesh.loop_triangles:
        out.extend(struct.pack("<HHH", *tri.vertices))
    print(obj.name, n, length // 3, len(out))
    return out


packed = bytearray()
for name, near, far in [("crag", 2352, 484), ("bluff", 2064, 406),
                        ("scree", 488, 80), ("shale", 606, 106)]:
    obj = skin(name)
    packed += export(obj, near)
    packed += export(obj, far)
(root / "talus.mesh").write_bytes(packed)
