"""
Small modelling kit for the arena bake, run inside Blender (see bake.py).

Blender space: +Z up, the creature faces -Y. The glTF export turns that into the game's +Y up, +Z forward.
Every part gets one flat vertex colour; any colour with a channel near full strength glows in the game's shader.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector


def lin(hex_colour):
    """'#rrggbb' -> linear RGBA, the space glTF vertex colours live in"""
    h = hex_colour.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def _obj(mesh, name='part'):
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    return o


def _from_bmesh(build, name='part'):
    bm = bmesh.new()
    build(bm)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return _obj(mesh, name)


def paint(o, colour):
    """One colour for the whole part"""
    mesh = o.data
    attr = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    c = lin(colour)
    for d in attr.data:
        d.color = c
    mesh.color_attributes.active_color = attr
    return o


def place(o, at=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    o.location = at
    o.rotation_euler = rot
    o.scale = scale
    return o


def smooth(o, levels=0):
    for p in o.data.polygons:
        p.use_smooth = True
    if levels:
        m = o.modifiers.new('sub', 'SUBSURF')
        m.levels = m.render_levels = levels
    return o


def bevel(o, width=0.02, segments=2):
    m = o.modifiers.new('bev', 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = 'ANGLE'
    return o


def ball(r, colour, at=(0, 0, 0), scale=(1, 1, 1), segs=16, levels=0):
    o = _from_bmesh(lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=max(6, segs // 2), radius=r))
    return smooth(place(paint(o, colour), at, scale=scale), levels)


def ico(r, colour, at=(0, 0, 0), detail=2, scale=(1, 1, 1)):
    o = _from_bmesh(lambda bm: bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=r))
    return smooth(place(paint(o, colour), at, scale=scale))


def block(size, colour, at=(0, 0, 0), rot=(0, 0, 0), bev=0.03, segs=2):
    o = _from_bmesh(lambda bm: bmesh.ops.create_cube(bm, size=1))
    place(paint(o, colour), at, rot, size)
    o.data.transform(Matrix.Diagonal((*size, 1)))
    o.scale = (1, 1, 1)
    return bevel(o, bev, segs) if bev else o


def cone(r1, r2, depth, colour, at=(0, 0, 0), rot=(0, 0, 0), segs=12, smooth_it=True):
    o = _from_bmesh(lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth))
    place(paint(o, colour), at, rot)
    return smooth(o) if smooth_it else o


def torus(major, minor, colour, at=(0, 0, 0), rot=(0, 0, 0), segs=24, ring=8):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=segs, minor_segments=ring)
    o = bpy.context.active_object
    return smooth(place(paint(o, colour), at, rot))


def rod(a, b, r, colour, segs=8, taper=1.0):
    """A tapered cylinder from point a to point b"""
    a, b = Vector(a), Vector(b)
    d = b - a
    o = cone(r, r * taper, d.length, colour, segs=segs)
    o.location = (a + b) / 2
    o.rotation_euler = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_euler()
    return o


def metaballs(blobs, colour, resolution=0.06):
    """Soft organic shapes: blobs are (x, y, z, radius); returns a plain mesh"""
    mb = bpy.data.metaballs.new('mb')
    mb.resolution = mb.render_resolution = resolution
    mb.threshold = 0.6
    for x, y, z, r in blobs:
        e = mb.elements.new()
        e.co = (x, y, z)
        e.radius = r
    o = _obj(mb, 'mb')
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    return smooth(paint(_obj(mesh), colour))


def carve(o, cutter):
    """Boolean: cuts cutter out of o, then drops the cutter"""
    m = o.modifiers.new('cut', 'BOOLEAN')
    m.operation = 'DIFFERENCE'
    m.object = cutter
    cutter.hide_set(True)
    return o


def ring_points(n, radius, z=0.0, start=0.0):
    return [(math.cos(start + i * 2 * math.pi / n) * radius, math.sin(start + i * 2 * math.pi / n) * radius, z) for i in range(n)]


def finish(parts, name, max_tris):
    """Applies every modifier, joins the parts into one object and thins it to max_tris"""
    dg = bpy.context.evaluated_depsgraph_get()
    baked = []
    for p in parts:
        mesh = bpy.data.meshes.new_from_object(p.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        mesh.transform(p.matrix_world)
        baked.append(_obj(mesh))
    for p in parts:
        bpy.data.objects.remove(p)
    for o in [o for o in bpy.data.objects if o.hide_get()]:
        bpy.data.objects.remove(o)
    with bpy.context.temp_override(active_object=baked[0], selected_editable_objects=baked):
        bpy.ops.object.join()
    o = baked[0]
    o.name = o.data.name = name
    o.data.triangulate() if hasattr(o.data, 'triangulate') else None
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if tris > max_tris:
        m = o.modifiers.new('thin', 'DECIMATE')
        m.ratio = max_tris / tris
    return o
