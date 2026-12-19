"""
The guns in your hands, one per power tier. Each gun is two meshes: <name>_body (vertex coloured) and <name>_glow
(drawn in the glow colour, it flares when you fire). Gun space in Blender: barrel along +Y, up +Z, the grip near
the origin; every muzzle tip sits at (0, 0.59, 0.035) (MUZZLE_LOCAL in gunModel.ts, after the glTF axis swap).
gun = BLASTER, gun2 = OVERCLOCKED, gun3 = ROOT.
"""
import math

from mathutils import Euler, Matrix, Vector

from kit import ball, bevel, block, cone, finish, rod, torus

G = '#2dff7a'
METAL, DARK, PANEL, STEEL = '#3a3f47', '#121418', '#8b939e', '#555d68'
FACE = (math.pi / 2, 0, 0)  # a torus lies flat; this turns it to face along the barrel


def _taper(front, rear, length, colour, at, bev=0.008):
    """A four-sided tapering bar along Y: front and rear are (width, height) of its two ends"""
    o = cone(0.7071, 0.7071 * rear[0] / front[0], length, colour, segs=4, smooth_it=False)
    o.data.transform(Matrix.Rotation(math.pi / 4, 4, 'Z'))
    o.data.transform(Matrix.Diagonal((front[0], front[0], 1, 1)))
    if rear[1] != rear[0] * front[1] / front[0]:  # rear height set separately: squash the rear ring
        for v in o.data.vertices:
            if v.co.z > 0:
                v.co.y *= (rear[1] / front[1]) / (rear[0] / front[0])
    for v in o.data.vertices:
        v.co.y *= front[1] / front[0]
    o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))  # axis along Y, wide end forward
    o.location = at
    return bevel(o, bev, 2)


def _stock(parts, end, colour=DARK, h=0.1):
    """Tapered stock from the receiver back to y=end with a cheek rest on top and a pad on the butt"""
    length = -0.12 - end
    parts += [
        _taper((0.07, h), (0.05, h * 0.7), length, colour, (0, -0.12 - length / 2, 0.005)),
        block((0.05, length * 0.55, 0.03), STEEL, (0, -0.14 - length * 0.3, h / 2 + 0.01), (0.12, 0, 0), bev=0.01),
        block((0.056, 0.03, h * 1.15), STEEL, (0, end, 0.0), bev=0.01),
    ]


def _grip(parts, y=-0.1, tilt=-0.3):
    parts += [
        block((0.062, 0.078, 0.17), DARK, (0, y, -0.13), (tilt, 0, 0), bev=0.014),
        block((0.066, 0.08, 0.03), STEEL, (0, y - 0.015, -0.2), (tilt, 0, 0), bev=0.008),
        block((0.012, 0.09, 0.012), METAL, (0, y + 0.075, -0.075), bev=0.002),
    ]


def _grip_finned(parts, y=-0.12, tilt=-0.5):
    """OVERCLOCKED grip: steeper, with cooling fins down the back strap"""
    parts += [block((0.058, 0.07, 0.17), DARK, (0, y, -0.13), (tilt, 0, 0), bev=0.012)]
    parts += [block((0.07, 0.05, 0.075), STEEL, (0, y - 0.035, -0.205), (tilt, 0, 0), bev=0.008)]
    for i in range(4):
        parts.append(block((0.07, 0.012, 0.014), METAL, (0, y - 0.055 - i * 0.021 * 0.5, -0.09 - i * 0.03), (tilt, 0, 0), bev=0))


def _grip_skeletal(parts, y=-0.1, tilt=-0.35):
    """ROOT grip: two thin rails with a gap between them, open like a frame"""
    for dy in (0.0, -0.075):
        parts.append(block((0.05, 0.016, 0.17), DARK, (0, y + dy * 0.95, -0.13 + dy * 0.1), (tilt, 0, 0), bev=0.005))
    parts += [
        block((0.056, 0.1, 0.014), STEEL, (0, y - 0.045, -0.215), (tilt, 0, 0), bev=0.005),
        block((0.05, 0.1, 0.014), METAL, (0, y - 0.01, -0.05), bev=0.005),
    ]


def _blaster_brake(parts):
    """Squared muzzle brake: a box with two side slots and a lighter collar; its glow ring is in the glow mesh"""
    parts += [
        rod((0, 0.44, 0.035), (0, 0.5, 0.035), 0.024, DARK, segs=16),
        block((0.082, 0.04, 0.082), PANEL, (0, 0.512, 0.035), bev=0.006),
        block((0.07, 0.085, 0.07), METAL, (0, 0.5475, 0.035), bev=0.01),
    ]
    parts += [block((0.074, 0.012, 0.05), DARK, (0, 0.545 + dy, 0.035), bev=0) for dy in (-0.012, 0.012)]
    parts += [block((0.026, 0.01, 0.075), DARK, (0, 0.575, 0.035), bev=0)]


def _blaster_body():
    parts = [
        block((0.09, 0.36, 0.11), METAL, (0, 0, 0), bev=0.014),
        block((0.075, 0.46, 0.06), DARK, (0, 0.1, 0.07), bev=0.012),
        block((0.094, 0.2, 0.045), PANEL, (0, -0.02, -0.005), bev=0.006),
        block((0.1, 0.27, 0.085), METAL, (0, 0.32, 0.035), bev=0.02, segs=3),
        block((0.11, 0.05, 0.09), STEEL, (0, 0.2, 0.035), bev=0.01),
        block((0.03, 0.3, 0.014), DARK, (0, 0.12, 0.108), bev=0.003),
        block((0.016, 0.1, 0.07), DARK, (-0.052, 0.07, -0.015), bev=0.006),
        block((0.016, 0.1, 0.07), DARK, (0.052, 0.07, -0.015), bev=0.006),
        block((0.012, 0.1, 0.012), DARK, (0, 0.0, -0.075), (0.2, 0, 0), bev=0.002),
    ]
    _blaster_brake(parts)
    _stock(parts, -0.3, METAL, 0.09)
    _grip(parts)
    parts += [block((0.1, 0.016, 0.014), DARK, (0, y, 0.035), bev=0) for y in (0.24, 0.28, 0.36, 0.4)]
    return finish(parts, 'gun_body', 4000)


def _blaster_glow():
    parts = [block((0.07, 0.012, 0.008), G, (0, y, 0.082), bev=0) for y in (0.25, 0.3, 0.35, 0.4)]
    parts += [rod((-0.062, 0.02, -0.015), (-0.062, 0.12, -0.015), 0.015, G, segs=12)]
    # thin ring set into the brake face, barrel bore glow inside it
    parts += [torus(0.026, 0.006, G, (0, 0.586, 0.035), FACE, segs=20, ring=6)]
    parts += [block((0.004, 0.14, 0.012), G, (0.047, -0.02, -0.005), bev=0)]
    parts += [block((0.004, 0.12, 0.02), G, (0.0555, 0.25, 0.035), bev=0)]
    return finish(parts, 'gun_glow', 800)


def gun():
    return [_blaster_body(), _blaster_glow()]


def _heat_sink(parts):
    """A shared base plate with five gunmetal fins, each tapering toward its top: the tall spine"""
    parts.append(block((0.08, 0.5, 0.05), DARK, (0, 0.08, 0.08), bev=0.012))
    parts.append(block((0.085, 0.24, 0.016), DARK, (0, 0.04, 0.113), bev=0.004))
    for y in (-0.05, -0.005, 0.04, 0.085, 0.13):
        fin = cone(0.7071, 0.7071 * 0.55, 0.075, METAL, segs=4, smooth_it=False)
        fin.data.transform(Matrix.Rotation(math.pi / 4, 4, 'Z'))
        fin.data.transform(Matrix.Diagonal((0.078, 0.02, 1, 1)))
        fin.location = (0, y, 0.12 + 0.0375)
        parts.append(fin)


def _oc_body():
    parts = [
        block((0.1, 0.48, 0.115), METAL, (0, 0.0, 0.0), bev=0.014),
        block((0.104, 0.24, 0.045), PANEL, (0, -0.04, -0.005), bev=0.006),
        block((0.19, 0.16, 0.1), METAL, (0, 0.34, 0.035), bev=0.02),
        block((0.05, 0.3, 0.06), STEEL, (0, 0.4, 0.035), bev=0.012),
        rod((-0.055, 0.3, 0.035), (-0.055, 0.58, 0.035), 0.019, DARK, segs=14),
        rod((0.055, 0.3, 0.035), (0.055, 0.58, 0.035), 0.019, DARK, segs=14),
        rod((-0.055, 0.55, 0.035), (-0.055, 0.59, 0.035), 0.029, METAL, segs=14),
        rod((0.055, 0.55, 0.035), (0.055, 0.59, 0.035), 0.029, METAL, segs=14),
        block((0.12, 0.05, 0.09), STEEL, (0, 0.12, 0.035), bev=0.01),
        block((0.016, 0.12, 0.1), DARK, (-0.058, 0.04, -0.005), bev=0.006),
        block((0.016, 0.12, 0.1), DARK, (0.058, 0.04, -0.005), bev=0.006),
    ]
    _stock(parts, -0.34, DARK, 0.1)
    _grip_finned(parts)
    _heat_sink(parts)
    parts += [block((0.05, 0.02, 0.11), DARK, (0, y, 0.035), bev=0) for y in (0.27, 0.41)]
    return finish(parts, 'gun2_body', 5200)


def _oc_glow():
    parts = []
    for x in (-0.055, 0.055):
        for y in (0.33, 0.38, 0.43, 0.48, 0.53):
            parts.append(torus(0.027, 0.0085, G, (x, y, 0.035), FACE, segs=12, ring=4))
        parts.append(torus(0.033, 0.0075, G, (x, 0.592, 0.035), FACE, segs=12, ring=4))
    parts += [block((0.036, 0.012, 0.006), G, (0, y, 0.205), bev=0) for y in (-0.05, -0.005, 0.04, 0.085, 0.13)]
    parts += [block((0.004, 0.2, 0.02), G, (0.0525, 0.0, 0.0), bev=0), block((0.004, 0.2, 0.02), G, (-0.0525, 0.0, 0.0), bev=0)]
    parts += [block((0.03, 0.012, 0.012), G, (0, 0.2, 0.087), bev=0)]
    return finish(parts, 'gun2_glow', 1400)


def gun2():
    return [_oc_body(), _oc_glow()]


# the cage plates: (side, centre, size, rotation); they splay outward so the cage shows from behind
def _plates():
    out = []
    for s in (-1, 1):
        out.append((s, (s * 0.07, 0.1, 0.075), (0.012, 0.3, 0.075), (0, s * 0.5, -s * 0.1)))
        out.append((s, (s * 0.085, 0.3, 0.06), (0.01, 0.2, 0.05), (0, s * 0.35, -s * 0.18)))
    return out


def _plate_edge(centre, size, rot):
    """The outer top edge of a plate, found by turning its local corner by the plate's own rotation"""
    off = Euler(rot).to_matrix() @ Vector((0, 0, size[2] / 2))
    return tuple(Vector(centre) + off)


def _root_body():
    parts = [
        block((0.09, 0.34, 0.1), DARK, (0, -0.0, 0.0), bev=0.014),
        block((0.1, 0.12, 0.09), METAL, (0, 0.3, 0.03), bev=0.02),
        block((0.05, 0.3, 0.05), DARK, (0, 0.44, 0.035), bev=0.012),
        rod((0, 0.5, 0.035), (0, 0.575, 0.035), 0.02, STEEL, segs=16),
        block((0.05, 0.05, 0.03), METAL, (0, -0.06, 0.07), bev=0.008),
        block((0.05, 0.05, 0.03), METAL, (0, 0.25, 0.1), bev=0.008),
        # prongs that flank the barrel and hold the floating rings well off it
        block((0.016, 0.24, 0.016), STEEL, (-0.052, 0.4, 0.07), bev=0.004),
        block((0.016, 0.24, 0.016), STEEL, (0.052, 0.4, 0.07), bev=0.004),
        block((0.016, 0.24, 0.016), STEEL, (0, 0.4, -0.02), bev=0.004),
    ]
    # dark blades, thick enough to read at range; the glow strip on each outer edge lives in the glow mesh
    parts += [block(size, DARK, centre, rot, bev=0.004) for _, centre, size, rot in _plates()]
    _stock(parts, -0.3, METAL, 0.09)
    _grip_skeletal(parts)
    return finish(parts, 'gun3_body', 5600)


def _root_glow():
    core = (0, 0.12, 0.11)
    # a saturated green core that stays green rather than washing to white
    parts = [ball(0.036, '#00ff55', core, segs=16)]
    parts += [torus(0.058, 0.009, G, core, (0, math.pi / 2, 0.0), segs=18, ring=5)]
    parts += [torus(0.058, 0.009, G, core, (0, 0, 0), segs=18, ring=5)]
    parts += [torus(0.058, 0.009, G, core, (math.pi / 2, 0, 0), segs=18, ring=5)]
    # floating rings that shrink toward the muzzle and hover clear of the barrel
    for y, r in ((0.3, 0.062), (0.4, 0.054), (0.5, 0.046)):
        parts.append(torus(r, 0.008, G, (0, y, 0.035), FACE, segs=18, ring=5))
    for _, centre, size, rot in _plates():
        parts.append(block((0.007, size[1], 0.007), G, _plate_edge(centre, size, rot), rot, bev=0))
    parts += [block((0.012, 0.01, 0.05), G, (0, y, 0.0), bev=0) for y in (-0.15, -0.12, -0.09)]
    return finish(parts, 'gun3_glow', 1500)


def gun3():
    return [_root_body(), _root_glow()]


ALL = [gun, gun2, gun3]
