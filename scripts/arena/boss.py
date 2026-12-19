"""
KERNEL PANIC, the boss: a giant demonic skull-machine. Faces -Y, centred on the origin.
The shader tears slices sideways and chews the jaw, so every jaw part sits below z -1.2 and in front of y 0.8,
and nothing else dips into that zone.
"""
import math

from kit import ball, block, carve, cone, finish, metaballs, rod, smooth, torus

BONE, BONE_DK, DARK, TOOTH = '#7a6862', '#3e2a2c', '#2a1618', '#b8aca0'
RED, HOT = '#ff3030', '#ff6040'
HP = math.pi / 2


def cranium():
    """Skull shell with deep sockets and a dark nose hole, angular brows and zygomatic wedges"""
    shell = metaballs([(0, 0.5, 1.4, 2.3), (0, -0.2, 0.8, 1.8), (0, -0.7, -0.1, 1.3),
                       (-1.05, -0.5, 0.0, 0.9), (1.05, -0.5, 0.0, 0.9)], BONE, resolution=0.12)
    for s in (-1, 1):
        carve(shell, ball(0.72, DARK, (s * 0.85, -1.7, 0.6), (1.0, 1.5, 1.1), segs=12))
    carve(shell, cone(0.42, 0.02, 1.2, DARK, (0, -1.85, -0.35), (HP - 0.3, 0, 0), segs=3))
    parts = [smooth(shell)]
    for s in (-1, 1):
        parts += eye(s) + brow(s)
        # zygomatic wedge sweeping back to the jaw hinge
        parts += [block((1.1, 0.5, 0.4), BONE, (s * 1.35, -0.5, -0.2), (0.0, 0.0, s * 0.45), bev=0.06)]
        parts += [block((0.5, 0.6, 0.5), BONE_DK, (s * 1.95, 0.0, -0.1), (0, 0, s * 0.3), bev=0.05)]
    return parts


def eye(s):
    """Ember sunk in its socket: dark rim, small red ball, hot slit core"""
    x = s * 0.85
    return [torus(0.5, 0.06, DARK, (x, -1.5, 0.6), (HP - 0.1, 0, 0), segs=16, ring=5),
            ball(0.28, RED, (x, -1.3, 0.6), segs=10),
            block((0.07, 0.1, 0.5), HOT, (x, -1.5, 0.6), bev=0)]


def brow(s):
    """Angular wedge slab slanted over the socket, thick at the nose, with a stud and a sharp outer tip"""
    out = [block((1.25, 0.5, 0.36), BONE_DK, (s * 0.75, -1.6, 1.3), (0, s * 0.45, 0), bev=0.05),
           cone(0.2, 0.0, 0.7, BONE_DK, (s * 1.55, -1.5, 1.55), (HP, 0, -s * 1.1), segs=4),
           cone(0.1, 0.05, 0.14, RED, (s * 0.4, -1.88, 1.3), (HP, 0, 0), segs=6)]
    return out


def tooth(x, y, z, length, r, down):
    return cone(r, 0.0, length, TOOTH, (x, y, z - length / 2 * (1 if down else -1)), (math.pi if down else 0, 0, 0), segs=4)


def upper_teeth():
    """Flat incisors in the middle, two big canines, small molars"""
    out = []
    for i in range(-5, 6):
        canine, inc = abs(i) == 3, abs(i) < 3
        length = 0.95 if canine else (0.4 if inc else 0.5)
        out.append(tooth(i * 0.3, -1.55 + abs(i) * abs(i) * 0.03, -1.22, length, 0.2 if canine else 0.14, True))
    return out


def jaw():
    """Separate lower jaw: thin tapered U bone, squared chin, ramus bars up behind the cheekbones"""
    parts = [block((1.2, 0.4, 0.4), BONE, (0, -1.5, -2.0), bev=0.07)]
    for s in (-1, 1):
        parts += [block((0.4, 1.9, 0.38), BONE, (s * 0.8, -0.65, -1.95), (0, 0, -s * 0.35), bev=0.06),
                  block((0.38, 0.42, 1.0), BONE, (s * 1.35, 0.55, -1.65), bev=0.06)]
        parts += [block((0.3, 0.3, 0.3), BONE_DK, (s * 1.35, 0.7, -1.2), bev=0.04)]
    # lower fangs sit between the upper ones (half pitch) and stay shorter so tips never cross
    for i in range(-4, 4):
        parts.append(tooth(i * 0.3 + 0.15, -1.5, -1.8, 0.45 if abs(i) != 3 else 0.7, 0.12, False))
    parts += [block((1.8, 0.5, 0.12), RED, (0, -1.0, -1.55), bev=0)]
    return parts


def horns():
    """Thick curved horns splayed out and up: dark segments, red stripes between them, glowing cap"""
    parts = []
    for s in (-1, 1):
        pts = [(1.2, 0.3, 2.4), (1.8, 0.2, 2.8), (2.4, 0.0, 3.2), (2.9, -0.3, 3.8), (3.1, -0.6, 4.4)]
        for i in range(len(pts) - 1):
            a, b = pts[i], pts[i + 1]
            parts.append(rod((s * a[0], a[1], a[2]), (s * b[0], b[1], b[2]), 0.42 - i * 0.08, DARK, segs=6, taper=0.82))
            parts.append(torus(0.36 - i * 0.07, 0.05, RED, (s * b[0], b[1], b[2]), (0.8, s * 0.9, 0), segs=10, ring=4))
        parts.append(cone(0.12, 0.0, 0.7, RED, (s * 3.15, -0.65, 4.7), (0, s * 0.2, 0), segs=5))
    return parts


def crown():
    """Spikes round the back of the cranium and branching circuit traces up the forehead"""
    parts = []
    for i in range(7):
        a = math.radians(-60 + i * 20)
        x, y, z = math.sin(a) * 1.9, 0.6 + math.cos(a) * 0.3, 3.0 - abs(a) * 0.6
        parts.append(cone(0.2, 0.0, 1.0, DARK, (x * 0.8, y, z + 0.4), (0, a * 0.7, 0), segs=5))
    t = 0.07
    parts += [block((t, 0.06, 1.1), RED, (0, -1.75, 2.25), bev=0)]
    for s in (-1, 1):
        parts += [block((0.5, 0.06, t), RED, (s * 0.25, -1.7, 1.9), bev=0),
                  block((t, 0.06, 0.5), RED, (s * 0.5, -1.7, 2.15), bev=0),
                  block((0.4, 0.06, t), RED, (s * 0.7, -1.62, 2.4), bev=0),
                  block((t, 0.06, 0.45), RED, (s * 0.9, -1.55, 2.62), bev=0)]
        for nx, nz in ((0.5, 1.9), (0.9, 2.4), (0.9, 2.85), (0, 2.8)):
            parts.append(ball(0.09, HOT, (s * nx, -1.68, nz), segs=6))
    return parts


def zig(p, q, n, amp, r, colour):
    """A jagged strip from p to q with n kinks"""
    out, prev = [], p
    for k in range(1, n + 1):
        f = k / n
        nxt = tuple(p[i] + (q[i] - p[i]) * f for i in range(3))
        if k < n:
            nxt = (nxt[0] + amp * (-1) ** k, nxt[1], nxt[2])
        out.append(rod(prev, nxt, r, colour, segs=4))
        prev = nxt
    return out


def cracks_and_spine():
    """Glowing cracks from the temples, trailing cables, a few shards orbiting well clear of the face"""
    parts = []
    for s in (-1, 1):
        parts += zig((s * 1.55, -1.0, 2.2), (s * 1.3, -1.2, 0.95), 5, 0.12, 0.05, RED)
        parts += zig((s * 1.2, -1.5, 1.2), (s * 1.9, -0.4, 0.3), 4, 0.1, 0.04, RED)
    for i in range(5):
        parts.append(rod((-0.6 + i * 0.3, 1.4, -0.5), (-1.2 + i * 0.6, 2.4, -2.0 - i % 2 * 0.3), 0.12, DARK, segs=5))
    for i in range(6):
        a = i * math.pi / 3 + 0.4
        at = (math.cos(a) * 2.5, 1.0 + math.sin(a) * 1.4, 1.8 + (i % 3) * 0.7)
        parts.append(cone(0.2, 0.0, 0.9, RED if i % 2 else BONE_DK, at, (0.6 * i, 0.5, a), segs=4))
    return parts


def boss():
    parts = cranium() + upper_teeth() + jaw() + horns() + crown() + cracks_and_spine()
    parts.append(torus(2.25, 0.12, RED, (0, 1.0, 1.2), (HP, 0, 0), segs=40, ring=6))
    return finish(parts, 'boss', 22000)


ALL = [boss]
