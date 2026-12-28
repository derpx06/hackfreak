"""Glitch, the HackFreak mascot (original artwork), modelled and path-traced in Blender.

The site ships only the rendered pictures. To redraw them (CPU only, a few minutes):
    blender -b -P tools/mascot/glitch.py -- <outdir> [samples] [pixels] [moods]
    magick <outdir>/glitch-<mood>.png -trim -resize 800x800 -background none -gravity center -extent 800x800 -quality 90 site/public/mascot/<mood>.webp

The running strip is twelve frames, run0 to run11, rendered at 700 and set side by side at one shared crop:
    magick montage run0.png[BOX] ... run11.png[BOX] -background none -tile 12x1 -geometry 360x+0+0 site/public/mascot/run.webp

Z is up and the figure faces -Y, so the viewer's right is +X.
"""

import math
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index("--") + 1 :]
OUT = ARGS[0]
SAMPLES = int(ARGS[1]) if len(ARGS) > 1 else 160
PIXELS = int(ARGS[2]) if len(ARGS) > 2 else 1200
MOODS = ARGS[3].split(",") if len(ARGS) > 3 else ["happy", "confused", "dead", "sleepy"]


def V(*p):
    return Vector(p)


def linear(hex_):
    c = [((hex_ >> s) & 255) / 255 for s in (16, 8, 0)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]


LIME, VIOLET, PINK = 0xB6FF3B, 0x8A6BFF, 0xFF5FA2


# ---------------------------------------------------------------- materials


def material(name, color, rough=0.45, metal=0.0, coat=0.0, sheen=0.0, emit=0.0, bump=None, grain=0.0):
    """bump = (noise scale, strength, kind); grain varies the roughness so surfaces are not perfectly even."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    put = lambda key, value: setattr(bsdf.inputs[key], "default_value", value)
    put("Base Color", linear(color))
    put("Roughness", rough)
    put("Metallic", metal)
    put("Coat Weight", coat)
    put("Coat Roughness", 0.12)
    if sheen:
        put("Sheen Weight", sheen)
        put("Sheen Roughness", 0.45)
        put("Sheen Tint", linear(0xB9AEFF))
    if emit:
        put("Emission Color", linear(color))
        put("Emission Strength", emit)
    coords = nt.nodes.new("ShaderNodeTexCoord")
    if bump:
        scale, strength, kind = bump
        if kind == "weave":
            tex = nt.nodes.new("ShaderNodeTexVoronoi")
            tex.inputs["Scale"].default_value = scale
            height = tex.outputs["Distance"]
        else:
            tex = nt.nodes.new("ShaderNodeTexNoise")
            tex.inputs["Scale"].default_value = scale
            tex.inputs["Detail"].default_value = 4
            height = tex.outputs["Fac"]
        nt.links.new(coords.outputs["Object"], tex.inputs["Vector"])
        node = nt.nodes.new("ShaderNodeBump")
        node.inputs["Strength"].default_value = strength
        node.inputs["Distance"].default_value = 0.02
        nt.links.new(height, node.inputs["Height"])
        nt.links.new(node.outputs["Normal"], bsdf.inputs["Normal"])
    if grain:
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 3.5
        noise.inputs["Detail"].default_value = 8
        nt.links.new(coords.outputs["Object"], noise.inputs["Vector"])
        remap = nt.nodes.new("ShaderNodeMapRange")
        remap.inputs["From Min"].default_value = 0.3
        remap.inputs["From Max"].default_value = 0.7
        remap.inputs["To Min"].default_value = max(0.02, rough - grain)
        remap.inputs["To Max"].default_value = rough + grain
        nt.links.new(noise.outputs["Fac"], remap.inputs["Value"])
        nt.links.new(remap.outputs["Result"], bsdf.inputs["Roughness"])
    return m


def materials():
    return dict(
        shell=material("shell", 0xF2EADB, 0.33, coat=0.25, bump=(240, 0.06, "noise"), grain=0.09),
        bezel=material("bezel", 0x17161D, 0.3, coat=0.3, grain=0.08),
        dark=material("dark", 0x1D1C24, 0.5, bump=(180, 0.1, "noise"), grain=0.08),
        hoodie=material("hoodie", 0x8577C4, 0.92, sheen=0.55, bump=(85, 0.55, "weave")),
        rib=material("rib", 0x6A5FA8, 0.95, sheen=0.5, bump=(110, 0.5, "weave")),
        jogger=material("jogger", 0x4A4763, 0.93, sheen=0.3, bump=(95, 0.5, "weave")),
        glove=material("glove", 0xE9E5D9, 0.42, coat=0.15, bump=(200, 0.05, "noise"), grain=0.08),
        steel=material("steel", 0xC9C9CF, 0.3, metal=1, grain=0.12),
        alu=material("alu", 0x9D9CA8, 0.36, metal=1, grain=0.07),
        leather=material("leather", 0x151419, 0.55, bump=(60, 0.35, "weave"), grain=0.1),
        upper=material("upper", 0xEDE8DC, 0.38, coat=0.2, bump=(160, 0.04, "noise"), grain=0.05),
        rubber=material("rubber", 0x191820, 0.75, bump=(150, 0.15, "noise")),
        lime=material("lime", LIME, 0.4, coat=0.2, bump=(150, 0.08, "noise")),
        violet=material("violet", VIOLET, 0.38, coat=0.25),
        pink=material("pink", PINK, 0.35, coat=0.3),
        glow=material("glow", LIME, 0.3, emit=3.2),
        soft_glow=material("soft_glow", LIME, 0.25, coat=0.6, emit=1.3),
        violet_glow=material("violet_glow", VIOLET, 0.3, coat=0.4, emit=0.5),
        off=material("off", 0x5E5B68, 0.2, coat=0.8),
        white=material("white", 0xFFFFFF, 0.5),
        ink=material("ink", 0x101800, 0.6),
    )


# ---------------------------------------------------------------- shapes


def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def empty(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    o.location, o.rotation_euler = loc, rot
    return link(o, parent)


def mesh_object(name, bm, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    o.location, o.rotation_euler = loc, rot
    return link(o, parent)


def bevel(o, width, segments=5):
    m = o.modifiers.new("bevel", "BEVEL")
    m.width, m.segments, m.limit_method, m.angle_limit = width, segments, "ANGLE", math.radians(40)
    m.harden_normals = True
    return o


def box(size, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), r=0.02, segments=5):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((*size, 1)))
    return bevel(mesh_object("box", bm, mat, parent, loc, rot), min(r, min(size) * 0.49), segments)


def slab(w, h, depth, corner, mat, parent, loc, r=0.02):
    """A rounded rectangle, extruded front to back."""
    pts = [(x, z) for x, _, z in rounded_loop(w / 2, h / 2, corner, 0, 16)[:-1]]
    bm = bmesh.new()
    near = [bm.verts.new((x, -depth / 2, z)) for x, z in pts]
    far = [bm.verts.new((x, depth / 2, z)) for x, z in pts]
    bm.faces.new(near)
    bm.faces.new(far[::-1])
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        bm.faces.new((near[j], near[i], far[i], far[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bevel(mesh_object("slab", bm, mat, parent, loc), r, 4)


def ring(outer, inner, depth, mat, parent, loc, r=0.03):
    """A rounded-rectangle frame with a window in it. Each of outer and inner is (width, height, corner, z)."""
    bm = bmesh.new()
    loops = []
    for y in (-depth / 2, depth / 2):
        for w, h, corner, dz in (outer, inner):
            pts = rounded_loop(w / 2, h / 2, corner, y, 16)[:-1]
            loops.append([bm.verts.new((x, py, z + dz)) for x, py, z in pts])
    front_out, front_in, back_out, back_in = loops
    n = len(front_out)
    for a, b in ((front_out, front_in), (back_in, back_out), (back_out, front_out), (front_in, back_in)):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bevel(mesh_object("ring", bm, mat, parent, loc), r, 5)


def cylinder(radius, depth, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), r=0.012, segments=96, top=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius if top is None else top, depth=depth)
    return bevel(mesh_object("cyl", bm, mat, parent, loc, rot), min(r, depth * 0.45), 3)


def ribbed(radius, height, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), ribs=44, squash=1.0):
    """An elastic cuff: a band with real ridges in it."""
    bm = bmesh.new()
    rings, steps = [], ribs * 6
    for z, k in ((-height / 2, 0.93), (-height * 0.36, 1.0), (height * 0.36, 1.0), (height / 2, 0.93)):
        ring = []
        for i in range(steps):
            a = i / steps * math.tau
            rr = radius * k * (1 + 0.035 * math.cos(a * ribs))
            ring.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr * squash, z)))
        rings.append(ring)
    for lower, upper in zip(rings, rings[1:]):
        for i in range(steps):
            bm.faces.new((lower[i], lower[(i + 1) % steps], upper[(i + 1) % steps], upper[i]))
    return mesh_object("rib", bm, mat, parent, loc, rot)


def ball(radius, mat, parent=None, loc=(0, 0, 0), scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=5, radius=radius, matrix=Matrix.Diagonal((*scale, 1)))
    return mesh_object("ball", bm, mat, parent, loc)


def torus(major, minor, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    bm = bmesh.new()
    steps, sides = 128, 32
    grid = []
    for i in range(steps):
        a = i / steps * math.tau
        ring = []
        for j in range(sides):
            b = j / sides * math.tau
            rr = major + minor * math.cos(b)
            ring.append(bm.verts.new((rr * math.cos(a) * scale[0], rr * math.sin(a) * scale[1], minor * math.sin(b) * scale[2])))
        grid.append(ring)
    for i in range(steps):
        for j in range(sides):
            n, k = (i + 1) % steps, (j + 1) % sides
            bm.faces.new((grid[i][j], grid[n][j], grid[n][k], grid[i][k]))
    return mesh_object("torus", bm, mat, parent, loc, rot)


def tube(points, radius, mat, parent=None, smooth=True):
    cu = bpy.data.curves.new("tube", "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = "3D", radius, 8, True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(points) - 1)
    for bp, p in zip(sp.bezier_points, points):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO" if smooth else "VECTOR"
    cu.materials.append(mat)
    return link(bpy.data.objects.new("tube", cu), parent)


def blob(name, chains, mat, parent=None, voxel=0.018, soften=6, creases=0.0, crease_size=0.3):
    """Soft, seamless forms: balls strung along each chain of (point, radius), melted into one skin."""
    bm = bmesh.new()
    for chain in chains:
        if len(chain) == 1:
            bmesh.ops.create_icosphere(bm, subdivisions=3, radius=chain[0][1], matrix=Matrix.Translation(chain[0][0]))
        for (a, ra), (b, rb) in zip(chain, chain[1:]):
            a, b = Vector(a), Vector(b)
            n = max(2, int((b - a).length / (min(ra, rb) * 0.16)) + 1)
            for i in range(n + 1):
                t = i / n
                bmesh.ops.create_icosphere(bm, subdivisions=3, radius=ra + (rb - ra) * t, matrix=Matrix.Translation(a.lerp(b, t)))
    o = mesh_object(name, bm, mat, parent)
    remesh = o.modifiers.new("remesh", "REMESH")
    remesh.mode, remesh.voxel_size, remesh.use_smooth_shade = "VOXEL", voxel, True
    smooth = o.modifiers.new("smooth", "SMOOTH")
    smooth.factor, smooth.iterations = 0.7, soften
    if creases:
        tex = bpy.data.textures.new(name, "CLOUDS")
        tex.noise_scale, tex.noise_depth = crease_size, 1
        d = o.modifiers.new("creases", "DISPLACE")
        d.texture, d.strength, d.mid_level, d.texture_coords = tex, creases, 0.5, "LOCAL"
    return o


def front(obj, x, z, lift=0.0):
    """The point on an object's front surface at (x, z), for seams and badges that must sit on it."""
    bpy.context.view_layer.update()
    hit, co, _, _ = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).ray_cast(V(x, -6, z), V(0, 1, 0))
    return V(x, (co.y if hit else -0.5) - lift, z)


def text(body, size, mat, parent, loc, rot=(math.pi / 2, 0, 0), depth=0.006):
    cu = bpy.data.curves.new("text", "FONT")
    cu.body, cu.size, cu.align_x, cu.align_y, cu.extrude, cu.offset = body, size, "CENTER", "CENTER", depth, size * 0.012
    cu.materials.append(mat)
    o = bpy.data.objects.new("text", cu)
    o.location, o.rotation_euler = loc, rot
    return link(o, parent)


# ---------------------------------------------------------------- the face

W, H = 1040, 720
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)


def box_blur(a, r):
    for axis in (0, 1):
        pad = [(r + 1, r) if i == axis else (0, 0) for i in range(a.ndim)]
        c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis)
        n = a.shape[axis]
        a = (np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis) - np.take(c, range(n), axis)) / (2 * r + 1)
    return a


def cover(distance):
    """Anti-aliased coverage from a signed distance in pixels."""
    return np.clip(0.5 - distance / 1.6, 0, 1)


def oval(cx, cy, rx, ry):
    return cover((np.hypot((X - cx) / rx, (Y - cy) / ry) - 1) * min(rx, ry))


def stroke(points, width):
    """A round-capped line through the points."""
    d = np.full(X.shape, 1e9, np.float32)
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        vx, vy = bx - ax, by - ay
        t = np.clip(((X - ax) * vx + (Y - ay) * vy) / (vx * vx + vy * vy + 1e-6), 0, 1)
        d = np.minimum(d, np.hypot(X - ax - t * vx, Y - ay - t * vy))
    return cover(d - width / 2)


def arc(cx, cy, rx, ry, a0, a1, width):
    return stroke([(cx + rx * math.cos(a), cy + ry * math.sin(a)) for a in np.linspace(math.radians(a0), math.radians(a1), 24)], width)


def face_image(mood):
    lit = np.zeros((H, W, 3), np.float32)

    def paint(mask, color):
        nonlocal lit
        lit = lit * (1 - mask[..., None]) + np.array(color, np.float32) * mask[..., None]

    top, low, dark = (0.55, 0.98, 0.12), (0.85, 1.0, 0.55), (0.0, 0.05, 0.02)

    def eye(cx, cy, rx, ry):
        mix = np.clip((Y - cy + ry) / (2 * ry), 0, 1)[..., None]
        paint(oval(cx, cy, rx, ry), np.array(top, np.float32) * (1 - mix) + np.array(low, np.float32) * mix)
        paint(oval(cx + rx * 0.02, cy + ry * 0.08, rx * 0.56, ry * 0.6), (0.05, 0.2, 0.04))
        paint(oval(cx + rx * 0.32, cy - ry * 0.34, rx * 0.33, ry * 0.27), (1, 1, 1))
        paint(oval(cx - rx * 0.3, cy + ry * 0.36, rx * 0.14, ry * 0.11), (1, 1, 1))

    left, right = 292, 748
    if mood == "happy":
        for cx in (left, right):
            eye(cx, 292, 108, 138)
        mouth = oval(520, 466, 96, 94) * cover(466 - Y)
        paint(mouth, low)
        paint(oval(520, 540, 54, 34) * mouth, (1.0, 0.36, 0.6))
    elif mood == "confused":
        eye(left, 288, 108, 138)
        eye(right, 306, 82, 104)
        paint(stroke([(704, 150), (806, 184)], 26), top)
        paint(stroke([(446, 520), (482, 492), (520, 520), (558, 492), (594, 520)], 28), low)
    elif mood == "dead":
        for cx in (left, right):
            paint(stroke([(cx - 76, 216), (cx + 76, 368)], 46), low)
            paint(stroke([(cx + 76, 216), (cx - 76, 368)], 46), low)
        paint(arc(520, 470, 96, 34, 15, 165, 28), low)
        tongue = oval(556, 528, 40, 52) * cover(500 - Y)
        paint(tongue, (1.0, 0.36, 0.6))
    elif mood == "search":
        eye(left, 300, 96, 120)
        eye(right, 292, 150, 182)  # seen through the glass
        paint(oval(490, 520, 34, 38), low)
        paint(oval(490, 523, 18, 21), dark)
    elif mood.startswith("run"):
        for cx in (left, right):
            paint(arc(cx, 342, 94, 80, 200, 340, 40), low)
        mouth = oval(520, 452, 100, 100) * cover(452 - Y)
        paint(mouth, low)
        paint(oval(520, 532, 56, 34) * mouth, (1.0, 0.36, 0.6))
    else:  # sleepy
        for cx in (left, right):
            paint(arc(cx, 270, 92, 66, 25, 155, 34), low)
        paint(oval(520, 492, 38, 44), low)
        paint(oval(520, 496, 20, 24), dark)

    halo = box_blur(box_blur(box_blur(lit, 18), 18), 18)
    if mood != "dead":  # blush, soft as powder
        blush = np.maximum(oval(146, 450, 78, 40), oval(894, 450, 78, 40))
        blush = box_blur(box_blur(blush[..., None], 12), 12)[..., 0]
        paint(blush * 0.7, (1.0, 0.25, 0.5))
    base = np.zeros((H, W, 3), np.float32) + np.array((0.004, 0.02, 0.012), np.float32)
    base += (1 - np.clip(np.hypot((X - W / 2) / W, (Y - H / 2) / H) * 1.8, 0, 1))[..., None] * np.array((0.004, 0.045, 0.02), np.float32)
    # a fine diode grid, so it still reads as a screen up close
    grid = np.where(((X % 9) < 1.6) | ((Y % 9) < 1.6), 0.8, 1.0)[..., None]
    rgba = np.ones((H, W, 4), np.float32)
    rgba[:, :, :3] = np.clip((base + lit + halo * 0.45) * grid, 0, 1)
    img = bpy.data.images.new("face-" + mood, W, H, alpha=True)
    img.pixels.foreach_set(rgba[::-1].ravel())
    img.pack()
    return img


def screen(mood, parent, w, h, loc):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    # concentric rounded loops around the centre: a square grid bent into round corners folds over itself
    outline = [(x, z) for x, _, z in rounded_loop(w / 2, h / 2, 0.33, 0, 16)[:-1]]
    steps, n = 14, len(outline)

    def vertex(x, z):
        # glass bulges a little, like an old tube
        bulge = 0.035 * (1 - (2 * x / w) ** 2) * (1 - (2 * z / h) ** 2)
        return bm.verts.new((x, -bulge, z))

    centre = vertex(0, 0)
    loops = [[vertex(x * k / steps, z * k / steps) for x, z in outline] for k in range(1, steps + 1)]

    def face(*verts):
        f = bm.faces.new(verts)
        for loop in f.loops:
            loop[uv].uv = (loop.vert.co.x / w + 0.5, loop.vert.co.z / h + 0.5)

    for i in range(n):
        j = (i + 1) % n
        face(centre, loops[0][i], loops[0][j])
        for inner, outer in zip(loops, loops[1:]):
            face(inner[i], outer[i], outer[j], inner[j])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(f.normal.y for f in bm.faces) > 0:  # must face the camera, along -Y
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    m = material("screen", 0x050806, 0.09, coat=0.4)
    nt = m.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image, tex.extension = face_image(mood), "EXTEND"
    bsdf = nt.nodes["Principled BSDF"]
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.15
    bsdf.inputs["Specular IOR Level"].default_value = 0.3
    return mesh_object("screen", bm, m, parent, loc)


# ---------------------------------------------------------------- parts


def rounded_loop(hw, hh, r, y, n=10):
    pts = []
    for cx, cz, a0 in ((hw - r, hh - r, 0), (-(hw - r), hh - r, 90), (-(hw - r), -(hh - r), 180), (hw - r, -(hh - r), 270)):
        for i in range(n + 1):
            a = math.radians(a0 + i * 90 / n)
            pts.append((cx + r * math.cos(a), y, cz + r * math.sin(a)))
    return pts + [pts[0]]


def head(mood, M, parent):
    box((2.32, 1.52, 1.86), M["shell"], parent, r=0.56, segments=16)
    # the seam where the two halves of the case meet
    tube(rounded_loop(1.162, 0.932, 0.56, 0.12), 0.007, M["dark"], parent, smooth=False)
    ring((2.02, 1.58, 0.46, 0), (1.8, 1.22, 0.34, 0.08), 0.36, M["bezel"], parent, (0, -0.66, 0.01), r=0.035)
    screen(mood, parent, 1.82, 1.24, (0, -0.776, 0.09))
    for x, cap in ((0.4, "pink"), (0.6, "violet")):
        cylinder(0.072, 0.045, M["alu"], parent, (x, -0.85, -0.66), (math.pi / 2, 0, 0))
        cylinder(0.052, 0.075, M[cap], parent, (x, -0.875, -0.66), (math.pi / 2, 0, 0), r=0.018)
    ball(0.03, M["glow"] if mood != "dead" else M["off"], parent, (-0.6, -0.845, -0.65))
    text("HACK//FREAK", 0.082, M["alu"], parent, (-0.2, -0.845, -0.655), depth=0.002)


def headphones(mood, M, parent):
    R = 1.32
    arc = [(math.cos(a) * R, 0.1, math.sin(a) * R - 0.02) for a in [math.radians(16 + i * 148 / 10) for i in range(11)]]
    tube(arc, 0.055, M["dark"], parent)
    blob("pad", [[(Vector(p) * 0.945 + V(0, 0.006, 0), 0.07) for p in arc[3:8]]], M["leather"], parent, voxel=0.012)
    for s in (-1, 1):
        x = s * 1.33
        end = arc[0] if s > 0 else arc[-1]
        tube([end, (s * 1.36, 0.1, 0.2), (s * 1.38, 0.08, 0.02)], 0.04, M["steel"], parent)
        rot = (0, math.pi / 2, 0)
        torus(0.38, 0.11, M["leather"], parent, (s * 1.22, 0.08, -0.06), rot)
        cylinder(0.46, 0.2, M["dark"], parent, (x + s * 0.01, 0.08, -0.06), rot, r=0.07)
        cylinder(0.34, 0.06, M["alu"], parent, (x + s * 0.12, 0.08, -0.06), rot, r=0.02)
        torus(0.25, 0.02, M["glow"] if mood != "dead" else M["off"], parent, (x + s * 0.152, 0.08, -0.06), rot)
    # a telescopic antenna clipped to the band
    a = V(math.cos(math.radians(62)) * R, 0.1, math.sin(math.radians(62)) * R - 0.02)
    tip = V(1.3, 0.1, 1.47) if mood == "dead" else V(0.93, 0.1, 1.78)
    mid = V(0.96, 0.1, 1.68) if mood == "dead" else a.lerp(tip, 0.5)
    cylinder(0.075, 0.07, M["alu"], parent, a, (0, math.radians(28), 0))
    tube([a, a.lerp(mid, 0.55)], 0.036, M["steel"], parent, smooth=False)
    tube([a.lerp(mid, 0.55), mid], 0.026, M["steel"], parent, smooth=False)
    tube([mid, tip], 0.018, M["steel"], parent, smooth=False)
    ball(0.13, M["off"] if mood == "dead" else M["soft_glow"], parent, tip)


def capsule(a, b, radius, mat, parent):
    bm = bmesh.new()
    d = b - a
    turn = Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=48, radius1=radius, radius2=radius, depth=d.length, matrix=turn)
    for p in (a, b):
        bmesh.ops.create_icosphere(bm, subdivisions=4, radius=radius, matrix=Matrix.Translation(p))
    return mesh_object("capsule", bm, mat, parent)


def hand(M, parent, at, direction, side, pose):
    """Built pointing +Z with the palm to -Y and the thumb towards the body, then turned to `direction`."""
    spread = {"open": 1.0, "relaxed": 0.35, "grip": 0.1, "fist": 0.0}[pose]
    curl = {"open": 0.04, "relaxed": 0.3, "grip": 0.55, "fist": 0.8}[pose]
    g = empty("hand", at, parent=parent)
    # an explicit frame: fingers along `direction`, palm kept towards the camera whatever the arm does
    z = Vector(direction).normalized()
    y = (V(0, 1, 0) - z * z.y).normalized()
    g.rotation_euler = Matrix((y.cross(z), y, z)).transposed().to_euler()
    g.scale = (1.32, 1.32, 1.32)
    cylinder(0.075, 0.1, M["dark"], g, (0, 0, -0.035), r=0.012)  # the wrist joint
    box((0.31, 0.16, 0.21), M["glove"], g, (0, 0, 0.09), r=0.075, segments=10)
    for i in (-1, 0, 1):
        base = V(i * 0.102, 0, 0.19)
        if pose == "fist":  # folded right over into the palm
            knuckle = base + V(0, -0.05, 0.06)
            tip = knuckle + V(0, -0.075, -0.045)
        else:
            knuckle = base + V(i * 0.38 * spread, -curl, 1).normalized() * 0.092
            tip = knuckle + V(i * 0.46 * spread, -curl * 2.2, 1).normalized() * 0.074
        capsule(base - V(0, 0, 0.02), knuckle, 0.049, M["glove"], g)
        ball(0.04, M["dark"], g, knuckle)
        capsule(knuckle, tip, 0.047, M["glove"], g)
    t0 = V(-side * 0.135, -0.015, 0.06)
    t1 = t0 + V(-side * (0.7 + 0.4 * spread), -curl * 0.7, 0.55).normalized() * 0.1
    t2 = t1 + V(-side * 0.25, -curl * 1.6, 1).normalized() * 0.062
    if pose == "fist":  # the thumb lies across the folded fingers
        t1 = t0 + V(-side * 0.01, -0.11, 0.07)
        t2 = t1 + V(side * 0.075, -0.015, 0.03)
    capsule(t0, t1, 0.054, M["glove"], g)
    ball(0.043, M["dark"], g, t1)
    capsule(t1, t2, 0.049, M["glove"], g)
    return g


# shoulder, elbow, wrist, where the hand points, how it is held
ARMS = {
    "happy": {
        -1: ((-0.46, 0.02, 1.86), (-1.16, 0.12, 1.16), (-1.54, 0.02, 1.18), (0, 0, 1.0), "grip"),
        1: ((0.46, 0, 1.86), (1.18, -0.02, 1.46), (1.56, -0.2, 1.94), (0.22, -0.05, 1.0), "open"),
    },
    "confused": {
        -1: ((-0.46, 0, 1.86), (-1.04, 0.04, 1.34), (-1.42, -0.3, 1.66), (-0.55, -0.3, 0.6), "open"),
        1: ((0.46, 0, 1.86), (1.04, 0.04, 1.34), (1.42, -0.3, 1.66), (0.55, -0.3, 0.6), "open"),
    },
    "dead": {
        -1: ((-0.46, 0, 1.84), (-0.96, 0.02, 1.48), (-1.04, -0.04, 1.08), (-0.04, -0.02, -1), "relaxed"),
        1: ((0.46, 0, 1.84), (0.96, 0.02, 1.48), (1.04, -0.04, 1.08), (0.04, -0.02, -1), "relaxed"),
    },
    "sleepy": {
        -1: ((-0.46, 0, 1.84), (-0.96, 0.02, 1.46), (-0.98, -0.18, 1.1), (0.08, -0.2, -1), "relaxed"),
        1: ((0.46, 0, 1.84), (0.96, 0.02, 1.46), (0.98, -0.18, 1.1), (-0.08, -0.2, -1), "relaxed"),
    },
}


def standing():
    return [(side, V(side * 0.2, 0, 1.04), V(side * 0.28, -0.02, 0.76), V(side * 0.325, 0, 0.58), 0.0) for side in (-1, 1)]


def running(phase):
    """One frame of a run cycle, phase from 0 to 1: the arms, the legs and how high the body is."""
    arms, legs = {}, []
    for side in (-1, 1):
        a = math.tau * phase + (0 if side > 0 else math.pi)
        thigh = 1.05 * math.sin(a)
        bend = 0.25 + 1.55 * max(0.0, math.cos(a))
        hip = V(side * 0.22, 0, 1.1)
        knee = hip + V(0, -math.sin(thigh), -math.cos(thigh)) * 0.3
        ankle = knee + V(0, -math.sin(thigh - bend), -math.cos(thigh - bend)) * 0.28
        legs.append((side, hip, knee, ankle, -(thigh - bend) * 0.55))
        swing = -1.15 * math.sin(a)
        shoulder = V(side * 0.46, 0, 1.86)
        elbow = shoulder + V(side * 0.45, -math.sin(swing), -math.cos(swing)).normalized() * 0.52
        fore = V(side * 0.1, -math.sin(swing + 1.7), -math.cos(swing + 1.7)).normalized()
        wrist = elbow + fore * 0.46
        arms[side] = (tuple(shoulder), tuple(elbow), tuple(wrist), tuple(fore), "fist")
    return arms, legs, 0.16 * abs(math.sin(math.tau * phase))


RUN_FRAMES = 12
LEGS = {}
BOB = {}
for _i in range(RUN_FRAMES):
    ARMS[f"run{_i}"], LEGS[f"run{_i}"], BOB[f"run{_i}"] = running(_i / RUN_FRAMES)
ARMS["search"] = {
    -1: ((-0.46, 0, 1.86), (-1.04, 0.04, 1.42), (-1.2, -0.12, 1.08), (-0.1, -0.1, -1), "relaxed"),
    1: ((0.46, 0, 1.86), (1.34, -0.55, 1.5), (1.12, -1.34, 2.3), (-0.3, -0.1, 1.0), "grip"),
}


def body(mood, M, root):
    torso = [(V(0, 0.02, 1.2), 0.47), (V(0, 0, 1.5), 0.5), (V(0, 0.01, 1.76), 0.48)]
    chains = [torso, [(V(-0.36, 0.02, 1.84), 0.25), (V(0, 0.02, 1.92), 0.3), (V(0.36, 0.02, 1.84), 0.25)]]
    # the hood, slumped behind the neck
    chains.append([(V(-0.42, 0.12, 1.98), 0.15), (V(-0.24, 0.4, 1.9), 0.19), (V(0, 0.48, 1.84), 0.23), (V(0.24, 0.4, 1.9), 0.19), (V(0.42, 0.12, 1.98), 0.15)])
    for side, (s, e, w, _, _) in ARMS[mood].items():
        s, e, w = V(*s), V(*e), V(*w)
        chains.append([(s, 0.235), (s.lerp(e, 0.5) + V(0, 0, 0.015), 0.19), (e, 0.175), (e.lerp(w, 0.55), 0.16), (w, 0.135)])
    hoodie = blob("hoodie", chains, M["hoodie"], root, voxel=0.017, soften=9, creases=0.034, crease_size=0.27)

    for side, (s, e, w, point, pose) in ARMS[mood].items():
        e, w = V(*e), V(*w)
        cuff = ribbed(0.162, 0.17, M["rib"], root, w)
        cuff.rotation_euler = (w - e).normalized().to_track_quat("Z", "Y").to_euler()
        direction = Vector(point).normalized()
        if pose == "grip":
            capsule(w, w + V(0.01, 0, 0.14), 0.07, M["dark"], root)
            continue
        hand(M, root, w + (w - e).normalized() * 0.07 + direction * 0.07, direction, side, pose)

    ribbed(0.485, 0.17, M["rib"], root, (0, 0.012, 0.92), squash=0.93, ribs=72)
    torus(0.3, 0.075, M["rib"], root, (0, -0.01, 2.11), scale=(1.08, 0.98, 1))

    seam = lambda pts: tube([front(hoodie, x, z, 0.004) for x, z in pts], 0.0075, M["rib"], root)
    line = lambda a, b: [(a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6) for i in range(7)]
    for a, b in (((-0.22, 1.36), (0.22, 1.36)), ((-0.22, 1.36), (-0.36, 1.14)), ((0.22, 1.36), (0.36, 1.14)), ((-0.36, 1.14), (-0.34, 1.02)), ((0.36, 1.14), (0.34, 1.02))):
        seam(line(a, b))
    patch = front(hoodie, 0, 1.6, 0.012)
    box((0.3, 0.035, 0.18), M["leather"], root, patch, r=0.03)
    text(">_", 0.15, M["lime"], root, patch + V(0, -0.022, 0.004))
    for s in (-1, 1):
        eye = front(hoodie, s * 0.17, 1.98, 0.012)
        torus(0.03, 0.01, M["steel"], root, eye, (math.pi / 2, 0, 0))
        pts = [eye, front(hoodie, s * 0.215, 1.82, 0.035), front(hoodie, s * 0.2, 1.64, 0.028), front(hoodie, s * 0.23, 1.47, 0.03)]
        tube(pts, 0.019, M["lime"], root)
        cylinder(0.027, 0.1, M["steel"], root, pts[-1] + V(s * 0.004, 0, -0.05))

    # corrugated neck
    for i in range(5):
        torus(0.17, 0.032, M["dark"], root, (0, 0, 2.1 + i * 0.052))
    cylinder(0.16, 0.34, M["alu"], root, (0, 0, 2.22))

    pose = LEGS.get(mood) or standing()
    legs = [[(hip, 0.27), (knee, 0.215), (ankle, 0.148)] for _, hip, knee, ankle, _ in pose]
    legs.append([(V(-0.2, 0.02, 1.05), 0.27), (V(0.2, 0.02, 1.05), 0.27)])
    blob("joggers", legs, M["jogger"], root, voxel=0.012, soften=10, creases=0.014, crease_size=0.19)
    for side, hip, knee, ankle, pitch in pose:
        cuff = ribbed(0.178, 0.2, M["rib"], root, ankle)
        cuff.rotation_euler = (knee - ankle).normalized().to_track_quat("Z", "Y").to_euler()
        # the shoe hangs from the ankle, toe turned a little outward
        at = ankle - Matrix.Rotation(pitch, 3, "X") @ V(0, 0.1, 0.59) + V(side * 0.07, 0, 0)
        sneaker(M, root, at, side * (0.2 if mood not in LEGS else 0.04), pitch)
    return hoodie


def sole(mat, parent, z, height, grow, r):
    """A shoe outline: round toe, narrower heel."""
    bm = bmesh.new()
    pts = []
    for i in range(33):
        a = math.pi + i / 32 * math.pi
        pts.append(((0.235 + grow) * math.cos(a), -0.2 + (0.25 + grow) * math.sin(a)))
    for i in range(33):
        a = i / 32 * math.pi
        pts.append(((0.205 + grow) * math.cos(a), 0.19 + (0.19 + grow) * math.sin(a)))
    low = [bm.verts.new((x, y, z - height / 2)) for x, y in pts]
    high = [bm.verts.new((x, y, z + height / 2)) for x, y in pts]
    bm.faces.new(low[::-1])
    bm.faces.new(high)
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        bm.faces.new((low[i], low[j], high[j], high[i]))
    return bevel(mesh_object("sole", bm, mat, parent), r, 4)


def sneaker(M, root, loc, yaw, pitch=0.0):
    g = empty("shoe", loc, (pitch, 0, yaw), root)
    g.scale = (1.14, 1.1, 1.3)  # chunky, and taller to make up for the squashed legs
    sole(M["rubber"], g, 0.032, 0.064, 0.0, 0.026)
    sole(M["lime"], g, 0.112, 0.1, 0.012, 0.042)
    upper = blob("upper", [[(V(0, -0.26, 0.21), 0.17), (V(0, -0.08, 0.25), 0.2), (V(0, 0.12, 0.3), 0.205), (V(0, 0.2, 0.3), 0.175)]], M["upper"], g, voxel=0.008, soften=30)
    cylinder(0.15, 0.1, M["violet"], g, (0, 0.09, 0.43), r=0.03)  # padded collar
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()

    def top(x, y):
        # in the shoe's own space, so it works however the shoe is tipped
        hit, co, _, _ = upper.evaluated_get(dg).ray_cast(V(x, y, 3), V(0, 0, -1))
        return V(x, y, (co.z if hit else 0.42) + 0.008)

    tube([top(0, y) - V(0, 0, 0.022) for y in (-0.2, -0.12, -0.04, 0.02)], 0.075, M["violet"], g)  # tongue
    for i in range(3):
        y = -0.19 + i * 0.075
        tube([top(x, y) + V(0, 0, 0.05 - abs(x) * 0.45) for x in (-0.1, -0.05, 0, 0.05, 0.1)], 0.017, M["glove"], g)


def laptop(M, root):
    g = empty("laptop", (-1.5, 0.02, 1.42), (0, math.radians(-7), math.radians(-5)), root)
    g.scale = (0.86, 0.86, 0.86)
    # the grip: palm under the edge, three fingers behind the lid, the thumb in front of it
    box((0.34, 0.2, 0.17), M["glove"], g, (0.1, 0.0, -0.415), r=0.075, segments=10)
    for i in range(3):
        x = -0.015 + i * 0.105
        capsule(V(x, 0.095, -0.36), V(x - 0.01, 0.092, -0.2), 0.052, M["glove"], g)
    thumb = [V(0.04, -0.085, -0.39), V(-0.03, -0.11, -0.27), V(-0.045, -0.098, -0.16)]
    capsule(thumb[0], thumb[1], 0.063, M["glove"], g)
    ball(0.05, M["dark"], g, thumb[1])
    capsule(thumb[1], thumb[2], 0.055, M["glove"], g)
    box((0.98, 0.04, 0.66), M["alu"], g, (0, -0.028, 0), r=0.018)
    box((0.98, 0.035, 0.66), M["alu"], g, (0, 0.022, 0), r=0.016)
    box((0.95, 0.02, 0.63), M["dark"], g, (0, -0.003, 0), r=0.008)
    for body_, fg, mat_, x, z, tilt, w in (("HF", "ink", "lime", -0.2, 0.1, -9, 0.27), ("</>", "white", "violet", 0.21, 0.02, 11, 0.24), ("404", "white", "pink", -0.27, -0.17, 4, 0.21)):
        s = empty("sticker", (x, -0.052, z), (0, math.radians(tilt), 0), g)
        box((w, 0.006, w * 0.62), M[mat_], s, r=0.04)
        text(body_, w * 0.4, M[fg], s, (0, -0.006, 0), depth=0.002)


def magnifier(M, root):
    lens, fist = V(0.46, -1.42, 2.96), V(0.98, -1.34, 2.04)
    along = (lens - fist).normalized()
    glass = material("glass", 0xBFE9FF, 0.02, coat=1.0)
    glass.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.14
    face = (math.pi / 2, 0, 0)
    torus(0.46, 0.055, M["steel"], root, lens, face)
    torus(0.46, 0.03, M["violet"], root, lens - V(0, 0.05, 0), face)
    cylinder(0.445, 0.02, glass, root, lens, face, r=0.008)
    start = lens - along * 0.5
    capsule(start, fist - along * 0.2, 0.062, M["leather"], root)
    capsule(start + along * 0.04, start - along * 0.08, 0.08, M["alu"], root)
    across = along.cross(V(0, 1, 0)).normalized()
    ball(0.17, M["glove"], root, fist, (1.0, 0.85, 1.05))
    for k in (-1, 0, 1):  # three fingers wrapped round the handle
        at = fist + along * k * 0.1
        capsule(at + across * 0.12 - V(0, 0.09, 0), at - across * 0.12 - V(0, 0.11, 0), 0.052, M["glove"], root)
    capsule(fist + across * 0.15, fist + along * 0.2 - V(0, 0.08, 0), 0.06, M["glove"], root)


def props(mood, M, root):
    if mood == "search":
        magnifier(M, root)
    if mood == "happy":
        laptop(M, root)
    if mood == "confused":
        q = [(1.62, -0.2, 4.06), (1.72, -0.2, 4.3), (1.98, -0.2, 4.34), (2.12, -0.2, 4.13), (1.92, -0.2, 3.94), (1.86, -0.2, 3.74)]
        tube(q, 0.066, M["soft_glow"], root)
        ball(0.082, M["soft_glow"], root, (1.85, -0.2, 3.5))
    if mood == "sleepy":
        for x, z, k in ((1.6, 3.82, 0.2), (1.96, 4.2, 0.3)):
            tube([(x, -0.2, z + k), (x + k, -0.2, z + k), (x, -0.2, z), (x + k, -0.2, z)], k * 0.15, M["violet_glow"], root, smooth=False)


# ---------------------------------------------------------------- studio


def contact_shadow():
    n = 256
    yy, xx = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    rgba = np.zeros((n, n, 4), np.float32)
    rgba[:, :, 3] = np.clip(1 - np.hypot(xx, yy), 0, 1) ** 1.6 * 0.72
    img = bpy.data.images.new("shadow", n, n, alpha=True)
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    m = bpy.data.materials.new("shadow")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    black = nt.nodes.new("ShaderNodeEmission")
    black.inputs["Color"].default_value = (0, 0, 0, 1)
    clear = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(tex.outputs["Alpha"], mix.inputs["Fac"])
    nt.links.new(clear.outputs[0], mix.inputs[1])
    nt.links.new(black.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    face = bm.faces.new([bm.verts.new((x * 1.45, y * 0.95 - 0.1, -0.005)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for loop, co in zip(face.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uv].uv = co
    mesh_object("floor", bm, m, smooth=False)


def studio():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.012
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = PIXELS
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    # keeps the brand lime lime; the default transform greys it
    scene.view_settings.view_transform = "Khronos PBR Neutral"

    world = bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = linear(0x3A3852)
    bg.inputs["Strength"].default_value = 1.1

    aim = V(0, 0, 1.9)

    def area(loc, color, power, size):
        light = bpy.data.lights.new("a", "AREA")
        light.color, light.energy, light.size = linear(color)[:3], power, size
        o = bpy.data.objects.new("a", light)
        o.location = loc
        o.rotation_euler = (aim - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        link(o)

    area((3.6, -4.6, 5.8), 0xFFEBD6, 380, 3.2)  # key
    area((-4.6, -3.4, 2.4), 0xF5F1FF, 340, 4.5)  # fill
    area((-3.4, 2.8, 4.2), VIOLET, 190, 2.0)  # rim
    area((3.6, 2.6, 2.6), LIME, 130, 1.6)  # rim
    area((0, -1.0, 7.0), 0xFFFFFF, 110, 3.0)  # top

    contact_shadow()

    cam = bpy.data.cameras.new("c")
    cam.lens = 85
    o = bpy.data.objects.new("c", cam)
    o.location = (0, -13.7, 3.05)
    o.rotation_euler = (V(0, 0, 2.27) - Vector(o.location)).to_track_quat("-Z", "Y").to_euler()
    link(o)
    scene.camera = o


def build(mood):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M = materials()
    studio()
    run = mood.startswith("run")
    # a runner is seen from the side, heading right, still looking at us
    root = empty("glitch", rot=(0, 0, math.radians(55 if run else -15)))
    torso = empty("body", parent=None)
    icon = mood == "head"  # the face alone, for the header and the browser tab
    if icon:
        cam = bpy.context.scene.camera
        cam.data.lens = 128
        cam.rotation_euler = (V(0, 0, 2.95) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.data.objects.remove(bpy.data.objects["floor"])
    else:
        body(mood, M, torso)
    # parent the body after it is built: seams are placed by casting rays at it in world space
    for o in list(bpy.context.scene.collection.objects):
        if o.parent is None and o.type in ("MESH", "CURVE", "FONT", "EMPTY") and o != root and o.name != "floor":
            o.parent = root
    torso.scale = (0.9, 0.9, 0.76)
    lean, bob = (math.radians(11), BOB[mood]) if run else (0.0, 0.0)
    torso.rotation_euler.x = lean
    torso.location.z = bob
    tilt = {"happy": -8, "confused": 11, "dead": -12, "sleepy": 9, "search": 7}.get(mood, -3)
    if run:  # the big head lags a little behind the body
        step = 2 * math.tau * int(mood[3:]) / RUN_FRAMES
        tilt, bob = -3 + 4 * math.sin(step), 0.13 * abs(math.sin(step / 2 - 0.5))
    at = Matrix.Rotation(lean, 3, "X") @ V(0, 0, 2.72) + V(0, 0, bob)
    h = empty("head", at, (math.radians(4 if mood == "sleepy" else 0), math.radians(-tilt), math.radians(-34) if run else 0), root)
    head("happy" if icon else mood, M, h)
    headphones("happy" if icon else mood, M, h)
    h.scale = (1.08, 1.08, 1.08)
    before = set(bpy.context.scene.collection.objects)
    if not icon:
        props(mood, M, root)
    # "?" and "Z" were placed around a taller figure; bring them down with it
    if mood in ("confused", "sleepy"):
        for o in set(bpy.context.scene.collection.objects) - before:
            if o.parent == root:
                o.location.z -= 0.36


for mood in MOODS:
    build(mood)
    bpy.context.scene.render.filepath = f"{OUT}/glitch-{mood}.png"
    bpy.ops.render.render(write_still=True)
    print("rendered", mood, flush=True)
