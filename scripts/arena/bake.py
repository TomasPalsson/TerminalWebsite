"""
Bakes the arena's creatures, pickups and the blaster into public/models/arena.glb, one named mesh per kind.

  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python scripts/arena/bake.py -- public/models/arena.glb [preview.png]

Swarm.tsx reads the meshes by name; the vertex colours carry the whole look. With a second path it also renders a
lineup of everything to that PNG, to eyeball.
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from kit import clear  # noqa: E402
import big  # noqa: E402
import boss  # noqa: E402
import guns  # noqa: E402
import pickups  # noqa: E402
import small  # noqa: E402

# Every model file lists what it makes in ALL; each maker returns one object or a list of them
MODULES = [small, big, boss, pickups, guns]

args = sys.argv[sys.argv.index('--') + 1:]
out = args[0]


def export(path):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
        export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True,
        export_normals=True, export_texcoords=False,
    )


def preview(path, models):
    """Lines the models up left to right and renders them with Workbench, lit, in their vertex colours"""
    x = 0.0
    for o in models:
        # Turned a little, so the lineup shows depth and sides, not just faces
        o.rotation_euler.z = 0.65
        bpy.context.view_layer.update()
        half = o.dimensions.x / 2
        o.location.x = x + half
        x += half * 2 + 0.6
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.color_type = 'VERTEX'
    scene.display.shading.light = 'STUDIO'
    scene.render.resolution_x, scene.render.resolution_y = 2000, 700
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = x + 0.5
    cam.location = (x / 2, -20, 7)
    cam.rotation_euler = (1.25, 0, 0)
    scene.camera = cam
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


clear()
models = []
for module in MODULES:
    for make in module.ALL:
        made = make()
        models += made if isinstance(made, list) else [made]
export(out)
for o in models:
    print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris before thinning', tuple(round(d, 2) for d in o.dimensions))
if len(args) > 1:
    preview(args[1], models)
