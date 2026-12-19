"""
Things on the floor and in your hands: gems, chest, heart, magnet, bomb, the breakable data cache, the spammer's
packet. Dull bodies, glowing accents: the accents are what you spot from across a dark arena.
"""
import math

from kit import ball, block, cone, finish, ico, rod, torus

GOLD, GOLD_HI, GOLD_GLOW = '#b07c0c', '#ffe066', '#ffe24a'
HALF_PI = math.pi / 2


def xp():
    """A fat faceted data crystal (two cones, wide middle) round a hot mint core: the core is what sparkles at range"""
    top = cone(0.17, 0.0, 0.24, '#2bd66e', (0, 0, 0.12), segs=6, smooth_it=False)
    bottom = cone(0.17, 0.0, 0.24, '#0c6a32', (0, 0, -0.12), (math.pi, 0, 0), segs=6, smooth_it=False)
    core = ico(0.1, '#b8ffd8', detail=1)
    return finish([top, bottom, core], 'xp', 200)


def chest():
    """Bright gold box, domed lid, glowing trim, lock and a big jewel on top: it should read as reward from far away"""
    parts = [
        block((0.52, 0.36, 0.26), '#d89a1c', (0, 0, -0.06), bev=0.03),
        block((0.54, 0.38, 0.14), '#f0b830', (0, 0, 0.14), bev=0.05, segs=3),
        block((0.57, 0.41, 0.035), GOLD_GLOW, (0, 0, 0.065), bev=0),
        block((0.12, 0.05, 0.16), GOLD_GLOW, (0, -0.2, 0.03), bev=0.01),
        block((0.035, 0.06, 0.07), '#3a2a02', (0, -0.235, 0.03), bev=0),
        ico(0.105, '#ffffff', (0, 0, 0.29), detail=1, scale=(1, 1, 1.3)),
    ]
    parts += [block((0.05, 0.4, 0.4), GOLD_GLOW, (x, 0, 0.02), bev=0.01) for x in (-0.2, 0.2)]
    parts += [ball(0.035, GOLD_GLOW, (x, y, -0.2)) for x in (-0.24, 0.24) for y in (-0.15, 0.15)]
    return finish(parts, 'chest', 800)


def heart():
    """Two overlapping lobes sunk into a tapered body so the merge is soft, with a glowing white cross"""
    red = '#e8202e'
    parts = [ball(0.15, red, (s * 0.1, 0, 0.07), scale=(1, 0.9, 1), segs=14) for s in (-1, 1)]
    parts.append(ball(0.17, red, (0, 0, 0.0), scale=(1.3, 0.9, 1), segs=14))
    parts.append(cone(0.235, 0.02, 0.34, red, (0, 0, -0.14), (math.pi, 0, 0), segs=14))
    parts += [block((0.2, 0.03, 0.065), '#ffffff', (0, -0.2, 0.03), bev=0), block((0.065, 0.03, 0.2), '#ffffff', (0, -0.2, 0.03), bev=0)]
    return finish(parts, 'heart', 900)


def magnet():
    """Blue U (arch plus two straight legs) with a wide gap and big flat white poles tipped red and blue"""
    r, tube, foot = 0.17, 0.06, -0.08
    arch = [(math.cos(math.radians(d)) * r, 0, math.sin(math.radians(d)) * r) for d in range(0, 181, 22)]
    arch[-1] = (-r, 0, 0)
    pts = [(r, 0, foot)] + arch + [(-r, 0, foot)]
    parts = [rod(a, b, tube, '#2a7cff', segs=8) for a, b in zip(pts, pts[1:])]
    parts += [ball(tube, '#2a7cff', p, segs=8) for p in pts[1:-1]]
    parts += [block((0.15, 0.15, 0.08), '#ffffff', (s * r, 0, foot - 0.02), bev=0.01) for s in (-1, 1)]
    parts += [block((0.17, 0.17, 0.035), '#ff2020' if s < 0 else '#2a9cff', (s * r, 0, foot - 0.07), bev=0) for s in (-1, 1)]
    return finish(parts, 'magnet', 900)


def bomb():
    """Dark sphere with a fat red band, a thick fuse and a big white-gold spark: the band and spark are what you see"""
    parts = [ball(0.2, '#14161c', levels=1), cylinder_band()]
    parts.append(block((0.12, 0.12, 0.07), '#40444f', (0, 0, 0.2), bev=0.01))
    parts += [rod((0, 0, 0.23), (0.04, 0, 0.32), 0.03, '#b09a70'), rod((0.04, 0, 0.32), (0.11, 0, 0.38), 0.03, '#b09a70')]
    parts += [ball(0.13, '#ffe24a', (0.12, 0, 0.42)), ball(0.075, '#ffffff', (0.12, 0, 0.42))]
    parts += [rod((0.12, 0, 0.42), (0.12 + 0.17 * math.cos(a), 0, 0.42 + 0.17 * math.sin(a)), 0.018, '#ff9a1a') for a in (0.3, 1.5, 2.7, 4.2, 5.4)]
    return finish(parts, 'bomb', 900)


def cylinder_band():
    """A red belt round the bomb's waist, 15% of its height, just proud of the surface"""
    return cone(0.207, 0.207, 0.06, '#ff3a1a', segs=24)


def crate():
    """A chunk of cached data: dark frame, glowing cyan edges, a glowing diamond on each face; centred on its middle"""
    parts = [block((0.84, 0.84, 0.84), '#10161c', bev=0.05, segs=2)]
    for axis in range(3):
        for s in (-1, 1):
            size = [0.64, 0.64, 0.64]
            size[axis] = 0.03
            at = [0.0, 0.0, 0.0]
            at[axis] = s * 0.425
            parts.append(block(tuple(size), '#14505a', tuple(at), bev=0))
            glyph = [0.22, 0.22, 0.22]
            glyph[axis] = 0.04
            at2 = list(at)
            at2[axis] = s * 0.445
            rot = [0.0, 0.0, 0.0]
            rot[axis] = math.pi / 4
            parts.append(block(tuple(glyph), '#5ff2ff', tuple(at2), tuple(rot), bev=0))
    for axis in range(3):
        u, v = [i for i in range(3) if i != axis]
        for a in (-1, 1):
            for b in (-1, 1):
                size = [0.045, 0.045, 0.045]
                size[axis] = 0.88
                at = [0.0, 0.0, 0.0]
                at[u], at[v] = a * 0.42, b * 0.42
                parts.append(block(tuple(size), '#5ff2ff', tuple(at), bev=0))
    return finish(parts, 'crate', 1200)


def shot():
    """A sharp red-orange spike packet: bright tip pointing +Z game (-Y here), a hot core and a longer dark tail behind"""
    parts = [ico(0.075, '#ff4a1a', detail=1, scale=(1, 1.3, 1))]
    parts.append(cone(0.07, 0.0, 0.2, '#ff5a20', (0, -0.2, 0), (HALF_PI, 0, 0), segs=6, smooth_it=False))
    parts.append(cone(0.03, 0.0, 0.08, '#ffffff', (0, -0.28, 0), (HALF_PI, 0, 0), segs=6, smooth_it=False))
    parts.append(cone(0.055, 0.0, 0.26, '#a01818', (0, 0.2, 0), (-HALF_PI, 0, 0), segs=6, smooth_it=False))
    parts.append(ball(0.04, '#ffffff', (0, -0.04, 0), segs=8))
    return finish(parts, 'shot', 900)


ALL = [xp, chest, heart, magnet, bomb, crate, shot]
