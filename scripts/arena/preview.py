"""
Renders one model file's models to look at while refining them: <out>-front.png, <out>-side.png, <out>-top.png.

  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python scripts/arena/preview.py -- small /tmp/x

Front is what the player sees coming at them (the model faces -Y in Blender). Lit studio-style in the vertex
colours; colours with a channel near full strength glow in the game, so they look flat bright here.
Also prints each model's size and triangle count (budgets live in each finish() call).
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from kit import clear  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
module = __import__(args[0])
out = args[1]

VIEWS = {'front': ((0, -1, 0.35), 0), 'side': ((1, -0.6, 0.45), 0), 'top': ((0, -0.35, 1), 0)}


def lineup():
    clear()
    models = []
    for make in module.ALL:
        made = make()
        models += made if isinstance(made, list) else [made]
    bpy.context.view_layer.update()
    x = 0.0
    for o in models:
        half = max(o.dimensions) / 2
        o.location.x = x + half
        x += half * 2 + max(0.6, half * 1.2)
    return models, x


def shoot(width, name, direction):
    scene = bpy.context.scene
    cam = scene.camera
    d = [c for c in direction]
    n = (d[0] ** 2 + d[1] ** 2 + d[2] ** 2) ** 0.5
    centre = (width / 2, 0, 0)
    cam.location = (centre[0] + d[0] / n * 60, d[1] / n * 60, d[2] / n * 60)
    look = cam.location.copy()
    look.x -= centre[0]
    cam.rotation_euler = (-look).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = f'{out}-{name}.png'
    bpy.ops.render.render(write_still=True)


models, width = lineup()
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.color_type = 'VERTEX'
scene.display.shading.light = 'STUDIO'
scene.display.shading.show_cavity = True
scene.display.shading.show_shadows = True
scene.render.resolution_x, scene.render.resolution_y = 1800, 700
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
cam.data.type = 'ORTHO'
cam.data.ortho_scale = width + 0.6
cam.data.clip_end = 500
scene.camera = cam
for name, (direction, _) in VIEWS.items():
    shoot(width, name, direction)
for o in models:
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('MODEL', o.name, 'size', tuple(round(v, 2) for v in o.dimensions), 'tris', tris, 'thinned to', o.modifiers['thin'].ratio if 'thin' in o.modifiers else 1)
