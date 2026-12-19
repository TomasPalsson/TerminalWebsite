"""
The big ones: leak, daemon, spammer, locker. Sizes match the sim's radii (types.ts / DESIGN.md) and each model is centred on
the middle of its body, which is the sim's y. The shaders in swarmMaterial.ts move parts by height, so keep:
bug legs below z -0.22, daemon feet at the bottom.
"""
import math

from kit import ball, block, cone, finish, ico, metaballs, ring_points, rod, torus

GLOW_RED = '#ff3030'
PI2 = math.pi / 2


def _drip(x, y, top, bot, r, body, tip):
    # One continuous taper out of the body that ends in a teardrop, no gap between cone and droplet
    return [rod((x, y, top), (x, y, bot), r, body, segs=10, taper=0.4), ball(r * 0.62, tip, (x, y, bot - r * 0.35), (1, 1, 1.3))]


def leak():
    # Lumpy body, heavy sag, fat drips; big near-white cores (some pulled to the skin) show through the 78% opacity
    body, core, rim = '#2aa5b8', '#e4ffff', '#a8f4ff'
    blobs = [(0, 0, 0.05, 0.72), (0.5, -0.2, -0.3, 0.42), (-0.46, 0.2, -0.32, 0.4), (0.15, 0.42, 0.38, 0.36),
             (-0.34, -0.38, 0.3, 0.32), (0.0, -0.1, -0.62, 0.34), (0.4, 0.3, 0.1, 0.3)]
    parts = [metaballs(blobs, body, resolution=0.09)]
    parts += [ball(0.45, core, (0.05, -0.05, 0.05), levels=1), ball(0.26, core, (0.5, -0.45, 0.3)),
              ball(0.22, core, (-0.45, 0.25, -0.15)), ball(0.2, rim, (-0.2, 0.45, 0.45))]
    # pale rims on the silhouette so the blob separates from black
    parts += [torus(0.74, 0.03, rim, (0, 0, 0.1), (0.3, 0.2, 0), segs=32), torus(0.62, 0.025, rim, (0, 0, -0.2), (1.1, 0, 0.5), segs=28)]
    for x, y, top, bot, r in ((0.2, -0.1, -0.5, -1.15, 0.2), (-0.35, 0.2, -0.45, -1.0, 0.17), (0.55, -0.2, -0.3, -0.85, 0.15), (-0.1, -0.45, -0.25, -0.55, 0.12)):
        parts += _drip(x, y, top, bot, r, body, rim)
    return finish(parts, 'leak', 2600)


def _fist(s, iron, plate, vent, x, y, z):
    # Rounded knuckle block, finger ridges on the front, a glowing knuckle strip and a glowing wrist ring
    p = [block((0.7, 0.72, 0.56), plate, (x, y, z), (0, 0, s * 0.1), bev=0.12, segs=3),
         block((0.6, 0.06, 0.08), vent, (x, y - 0.38, z + 0.12), (0, 0, s * 0.1), bev=0)]
    p += [block((0.1, 0.16, 0.5), iron, (x + s * (k - 1.5) * 0.16, y - 0.38, z - 0.02), bev=0.03) for k in range(4)]
    p += [torus(0.22, 0.05, vent, (x, y, z + 0.38), (0, 0, 0), segs=16, ring=6)]
    return p


def _daemon_arm(s, iron, plate, vent, horn):
    # Tall layered pauldron well clear of the arm, forearm tilted outward, fist hanging low and wide
    p = [
        block((0.9, 0.9, 0.5), plate, (s * 0.98, 0, 1.12), (0, s * 0.3, 0), bev=0.08, segs=3),
        block((0.7, 0.74, 0.14), iron, (s * 1.08, 0, 1.46), (0, s * 0.3, 0), bev=0.04),
        cone(0.2, 0.0, 0.8, horn, (s * 1.12, 0, 1.9), (0, s * 0.3, 0), segs=8),
        rod((s * 1.0, 0, 0.8), (s * 1.1, 0, -0.1), 0.2, iron, taper=1.25),
        rod((s * 1.1, 0, -0.1), (s * 1.24, -0.04, -0.62), 0.27, plate, taper=0.85),
        block((0.2, 0.04, 0.3), vent, (s * 1.2, -0.3, -0.3), (0, s * 0.3, 0), bev=0),
    ]
    return p + _fist(s, iron, plate, vent, s * 1.28, -0.06, -0.98)


def _daemon_legs(s, iron, plate, vent):
    # Thigh tapers into the shin, one boot block, so it does not read as stacked crates
    return [
        rod((s * 0.45, 0, -0.5), (s * 0.46, -0.04, -1.2), 0.3, iron, segs=10, taper=0.72),
        block((0.62, 0.86, 0.26), plate, (s * 0.46, -0.1, -1.28), bev=0.08, segs=3),
        block((0.4, 0.06, 0.08), vent, (s * 0.46, -0.54, -1.24), bev=0),
    ]


def daemon():
    # Server-rack golem: glowing chest core and slot rows, hooded wide visor, tall shoulders and horns break the outline
    iron, plate, vent, horn = '#1c1c28', '#3a3a50', '#ff8a10', '#44445a'
    parts = [
        block((1.5, 1.0, 1.2), plate, (0, 0, 0.3), bev=0.1, segs=3),
        block((1.1, 0.1, 0.95), iron, (0, -0.52, 0.28), bev=0.03),
        ball(0.24, '#ffc060', (0, -0.55, 0.45), (1, 0.5, 1)),
        block((0.9, 0.72, 0.5), iron, (0, 0, -0.5), bev=0.06),
        block((0.8, 0.3, 0.3), vent, (0, -0.05, -0.5), bev=0),
        block((0.78, 0.7, 0.54), plate, (0, -0.1, 1.12), bev=0.08, segs=3),
        block((0.76, 0.08, 0.22), '#ffa030', (0, -0.46, 1.14), bev=0),
        block((0.9, 0.3, 0.5), iron, (0, 0.42, 0.7), bev=0.05),
    ]
    parts += [block((0.7, 0.05, 0.07), vent, (0, -0.56, 0.12 - i * 0.14), bev=0) for i in range(3)]
    parts += [block((0.3, 0.5, 0.06), vent, (x, 0.62, 0.55), bev=0) for x in (-0.3, 0.3)]
    parts += [rod((x, 0.5, 0.95), (x, 0.55, 1.7), 0.07, iron) for x in (-0.45, 0.45)]
    parts += [cone(0.14, 0.0, 0.9, horn, (s * 0.3, -0.06, 1.75), (0, s * 0.3, 0), segs=8) for s in (-1, 1)]
    for s in (-1, 1):
        parts += _daemon_arm(s, iron, plate, vent, horn) + _daemon_legs(s, iron, plate, vent)
    return finish(parts, 'daemon', 3600)


def spammer():
    # Hovering drone: wide flared cannon on -Y with a bright packet in the throat, glowing yellow core and fin tips, red thruster behind
    shell, dark, glow = '#d9b32a', '#7a6a38', '#ffe24a'
    parts = [
        ball(0.34, shell, scale=(1.0, 1.0, 0.8), levels=1),
        cone(0.34, 0.2, 0.3, dark, (0, -0.4, 0), (PI2, 0, 0), segs=20),
        cone(0.2, 0.56, 0.3, shell, (0, -0.66, 0), (PI2, 0, 0), segs=20),
        torus(0.56, 0.045, glow, (0, -0.81, 0), (PI2, 0, 0), segs=28),
        torus(0.22, 0.04, glow, (0, -0.58, 0), (PI2, 0, 0), segs=20, ring=6),
        cone(0.5, 0.5, 0.04, '#241c0c', (0, -0.82, 0), (PI2, 0, 0), segs=20),
        ball(0.22, '#ff5a5a', (0, -0.78, 0)),
        ball(0.22, glow, (0, 0.0, 0.28), levels=1),
        torus(0.3, 0.03, glow, (0, 0.0, 0.0), (0, 0, 0), segs=24),
        rod((0, 0.15, 0.3), (0, 0.25, 0.6), 0.04, dark),
        ball(0.08, glow, (0, 0.25, 0.62)),
        cone(0.2, 0.12, 0.22, dark, (0, 0.34, 0), (-PI2, 0, 0), segs=12),
        cone(0.14, 0.2, 0.1, '#ff6a20', (0, 0.5, 0), (-PI2, 0, 0), segs=12),
        ball(0.15, '#ff8a30', (0, 0.52, 0.0), (1, 0.6, 1)),
    ]
    for a in (0, 2.09, 4.19):
        x, y, _ = ring_points(1, 0.34, start=a + PI2)[0]
        parts.append(block((0.07, 0.6, 0.44), dark, (x * 1.3, y * 1.3 + 0.1, -0.02), (0, 0, a), bev=0.02))
        parts.append(block((0.12, 0.16, 0.16), glow, (x * 2.0, y * 2.0 + 0.1, -0.02), bev=0))
    return finish(parts, 'spammer', 2200)


def _locker_shield(gold, trim, key):
    # The front: a huge padlock face with a rim, rivets, a thick shackle and a big glowing keyhole
    p = [
        block((1.62, 0.3, 1.5), trim, (0, -0.74, -0.08), bev=0.09, segs=3),
        block((1.42, 0.2, 1.3), gold, (0, -0.9, -0.08), bev=0.08, segs=3),
        torus(0.5, 0.12, gold, (0, -0.74, 0.95), (PI2, 0, 0), segs=24),
        block((0.36, 0.26, 0.2), trim, (-0.5, -0.74, 0.72), bev=0.03),
        block((0.36, 0.26, 0.2), trim, (0.5, -0.74, 0.72), bev=0.03),
        ball(0.2, '#0a0000', (0, -1.0, 0.05), (1, 0.3, 1)),
        ball(0.15, key, (0, -1.03, 0.1), (1, 0.4, 1)),
        block((0.15, 0.08, 0.4), key, (0, -1.03, -0.22), bev=0),
    ]
    p += [ball(0.07, '#e8c050', (x, -1.02, z), (1, 0.6, 1)) for x in (-0.55, 0.55) for z in (-0.6, 0.45)]
    p += [block((1.44, 0.05, 0.05), trim, (0, -1.0, z), bev=0) for z in (-0.5, -0.42)]
    return p


def _locker_back(steel, dark, key):
    # Soft back: tapered, stepped in towards the rear, with dull-red panels and glowing red vents
    edge = '#6a7080'
    p = [block((1.3, 0.3, 1.2), steel, (0, 0.62, 0.0), bev=0.1, segs=3),
         block((1.0, 0.2, 0.9), '#6a2a2a', (0, 0.84, 0.0), bev=0.07, segs=3),
         block((1.5, 0.05, 0.05), edge, (0, 0.46, 0.6), bev=0), block((1.5, 0.05, 0.05), edge, (0, 0.46, -0.6), bev=0)]
    p += [block((0.74, 0.05, 0.07), key, (0, 0.96, z), bev=0) for z in (-0.18, 0.0, 0.18)]
    p += [block((0.14, 0.4, 0.5), dark, (x, 0.5, 0.55), bev=0.03) for x in (-0.4, 0.4)]
    p += [rod((x, 0.7, 0.75), (x, 0.85, 1.1), 0.05, '#555b68') for x in (-0.4, 0.4)]
    p += [ball(0.05, '#ff6a6a', (x, 0.7, 1.12)) for x in (-0.4, 0.4)]
    return p


def locker():
    steel, dark, gold, key, trim = '#4c5260', '#2a2e36', '#c8961e', '#ff3a3a', '#7a5a14'
    parts = [
        block((1.5, 1.2, 1.6), steel, (0, 0.1, 0.0), bev=0.08, segs=3),
        block((1.3, 0.9, 0.1), dark, (0, 0.1, 0.85), bev=0.03),
        block((0.26, 0.5, 0.4), dark, (-0.72, 0.05, -0.1), bev=0.05),
        block((0.26, 0.5, 0.4), dark, (0.72, 0.05, -0.1), bev=0.05),
    ]
    parts += [block((0.5, 0.7, 0.62), dark, (x, 0.1, -0.98), bev=0.05) for x in (-0.42, 0.42)]
    parts += [block((0.2, 0.2, 0.3), '#6a707c', (x, 0.05, 0.3 * z), bev=0.02) for x in (-0.84, 0.84) for z in (-1, 1)]
    parts += [block((1.52, 0.05, 0.06), key, (0.0, 0.1, 0.4), bev=0)]
    parts += _locker_shield(gold, trim, key) + _locker_back(steel, dark, key)
    return finish(parts, 'locker', 3000)


ALL = [leak, daemon, spammer, locker]
