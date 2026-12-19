"""
The small swarm: bug, virus, worm. Sizes match the sim's radii (types.ts / DESIGN.md) and each model is centred on
the middle of its body, which is the sim's y. The shaders in swarmMaterial.ts move parts by height, so keep:
bug legs below z -0.22, daemon feet at the bottom.
Low segment counts everywhere: the swarm is seen small, so the budget goes to silhouette, not to smooth curves.
"""
import math

from kit import ball, block, cone, finish, ico, rod, torus

GLOW_RED = '#ff3030'
GLOW_AMBER = '#ffc020'
GLOW_PINK = '#ff4fe0'


def _leg(s, y, reach, shade, glow_tip=False):
    """Femur climbs out to a raised knee above the back line, tibia drops to the ground; only the tibia sits below z -0.22"""
    hip = (s * 0.24, y, 0.05)
    knee = (s * (0.46 + reach), y - 0.03, 0.31)
    foot = (s * (0.64 + reach), y + 0.06, -0.33)
    parts = [rod(hip, knee, 0.05, shade, segs=5, taper=1.0), ball(0.056, shade, knee, (1, 1, 1), segs=7),
             rod(knee, foot, 0.048, shade, segs=5, taper=0.3)]
    # the foot tip glows on every leg so the swarm sparkles along the floor
    parts.append(ball(0.03, GLOW_RED, foot, segs=6))
    return parts


def _bug_head():
    """Big wedge head, wide-set glowing eyes, long curved glowing mandibles: the face is what reads at range"""
    parts = [ball(0.18, '#5a1010', (0, -0.44, 0.04), (1.15, 1.0, 0.8), segs=10)]
    for s in (-1, 1):
        parts.append(ball(0.09, GLOW_RED, (s * 0.16, -0.5, 0.08), (0.9, 0.9, 1), segs=8))
        # mandible: base section sweeps forward, tip section hooks inward
        parts.append(rod((s * 0.09, -0.58, -0.02), (s * 0.15, -0.74, -0.04), 0.045, '#8a1818', segs=5, taper=0.6))
        parts.append(rod((s * 0.15, -0.74, -0.04), (s * 0.05, -0.9, -0.02), 0.03, '#ff4040', segs=5, taper=0.2))
        # antenna splays outward and up, clear of the eyes
        parts.append(rod((s * 0.1, -0.5, 0.17), (s * 0.3, -0.7, 0.34), 0.012, '#5a1010', segs=4))
        parts.append(ball(0.024, GLOW_RED, (s * 0.3, -0.7, 0.34), segs=5))
    return parts


def _bug_shell(shell, rim):
    """Two wing cases with a rim of glow along each outer edge and one glowing seam sunk into the join"""
    parts = [ball(0.27, shell, (s * 0.14, 0.2, 0.03), (0.78, 1.4, 0.8), segs=14) for s in (-1, 1)]
    parts.append(ball(0.1, GLOW_RED, (0, 0.2, 0.215), (0.28, 3.8, 0.2), segs=8))
    for s in (-1, 1):
        chain = [(s * 0.335, -0.06, 0.06), (s * 0.355, 0.2, 0.05), (s * 0.34, 0.46, 0.05), (s * 0.28, 0.6, 0.04)]
        parts += [rod(chain[i], chain[i + 1], 0.016, rim, segs=5) for i in range(3)]
    return parts


def bug():
    shell, plate, dark, leg = '#a81414', '#7a1212', '#4a0c0c', '#7a1818'
    parts = _bug_shell(shell, GLOW_RED)
    parts += [ball(0.2, plate, (0, -0.2, 0.05), (1.3, 0.8, 0.75), segs=14),
              ball(0.15, dark, (0, 0.62, 0.0), (1.0, 1.3, 0.7), segs=10)]
    parts += _bug_head()
    for s in (-1, 1):
        for y, reach in ((-0.22, 0.0), (0.05, 0.06), (0.36, 0.0)):
            parts += _leg(s, y, reach, leg)
    return finish(parts, 'bug', 2200)


def _spike(u, length, base, shade, tip=None):
    """Capsid spike along unit vector u: a cone with an optional glowing ball at the tip"""
    a = [c * 0.3 for c in u]
    b = [c * (0.3 + length) for c in u]
    parts = [rod(a, b, base, shade, segs=5, taper=0.35)]
    if tip:
        parts.append(ball(0.07, tip, [c * (0.3 + length + 0.03) for c in u], segs=8))
    return parts


def virus():
    """Mid-magenta capsid so it holds against black; glowing windows in the shell and a pink equator carry the accent"""
    core, spike, plate = '#a01c86', '#d035b0', '#b82a98'
    phi = (1 + 5 ** 0.5) / 2
    verts = [(0, s1, s2 * phi) for s1 in (-1, 1) for s2 in (-1, 1)]
    verts = verts + [(d[2], d[0], d[1]) for d in verts] + [(d[1], d[2], d[0]) for d in verts]
    parts = [ball(0.36, core, segs=18), torus(0.38, 0.04, GLOW_PINK, rot=(math.pi / 2, 0, 0), segs=24, ring=5)]
    for d in verts:
        n = math.sqrt(sum(c * c for c in d))
        parts += _spike([c / n for c in d], 0.3, 0.09, spike, GLOW_PINK)
    # eight tall cones on the cube-corner faces between the big spikes: they break the outline at range
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                parts += _spike([c / math.sqrt(3) for c in (sx, sy, sz)], 0.22, 0.075, plate)
    # glowing windows on the six axis poles: the core shows through the shell
    for ax in range(3):
        for sg in (-1, 1):
            u = [0, 0, 0]
            u[ax] = sg
            parts.append(ball(0.11, GLOW_PINK, [c * 0.33 for c in u], [0.45 if i == ax else 1 for i in range(3)], segs=8))
    return finish(parts, 'virus', 2400)


def worm():
    """One link of a chain: flat collars at y = +-0.4 mate with the neighbours, so a line of them reads as one snake"""
    hide, band, dark = '#b8861a', '#6a4c0c', '#2a1c04'
    parts = [ball(0.4, hide, scale=(0.9, 1.0, 0.82), segs=18)]
    # armour ridges over the back, front to rear
    parts += [torus(0.36 - abs(y) * 0.3, 0.04, band, (0, y, 0.0), (math.pi / 2, 0, 0), segs=18, ring=5) for y in (-0.15, 0.05, 0.25)]
    # collars: wide end on the body, flat narrow rim at the contact plane
    parts.append(cone(0.27, 0.21, 0.14, band, (0, 0.33, 0), (-math.pi / 2, 0, 0), segs=14))
    parts.append(cone(0.27, 0.21, 0.14, band, (0, -0.33, 0), (math.pi / 2, 0, 0), segs=14))
    # wrap-around visor in three glowing cells split by dark bars
    parts.append(ball(0.2, GLOW_AMBER, (0, -0.25, 0.17), (2.1, 0.6, 0.45), segs=12))
    parts += [block((0.03, 0.16, 0.12), dark, (s * 0.1, -0.25, 0.17), bev=0) for s in (-1, 1)]
    # heavy mandibles, angled forward and hooking in
    for s in (-1, 1):
        parts.append(rod((s * 0.17, -0.38, -0.08), (s * 0.3, -0.68, -0.1), 0.065, dark, segs=5, taper=0.6))
        parts.append(rod((s * 0.3, -0.68, -0.1), (s * 0.12, -0.9, -0.08), 0.045, dark, segs=5, taper=0.15))
        parts += [rod((s * 0.3, y, -0.08), (s * 0.46, y - 0.03, -0.32), 0.03, dark, segs=5, taper=0.4) for y in (-0.1, 0.18)]
    return finish(parts, 'worm', 1400)


ALL = [bug, virus, worm]
