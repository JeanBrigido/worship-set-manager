"""Celluloid pick renders for the guitar app.

Run headless with Blender 4.5 LTS (Cycles, CPU):
  blender -b --factory-startup -P picks.py -- badges              # a still pick per level -> out/pick_<kind>.png
  blender -b --factory-startup -P picks.py -- pick <kind> [preview] # level-up spin-in -> out/level_<kind>/f_####.png
Then pack for the web with pack.py.
"""
import bpy, math, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SCENE = args[0] if args else "badges"
PREVIEW = "preview" in args[1:]

def pick_mesh(name, thick=0.045):
    # 351-style pick from the UI's SVG path (viewBox 0 0 100 110), tip down
    segs = [((50, 106), (40, 98), (8, 62), (4, 38)), ((4, 38), (0, 14), (22, 4), (50, 4)),
            ((50, 4), (78, 4), (100, 14), (96, 38)), ((96, 38), (92, 62), (60, 98), (50, 106))]
    pts = []
    for p0, p1, p2, p3 in segs:
        for i in range(48):
            t = i / 48
            x = (1 - t) ** 3 * p0[0] + 3 * (1 - t) ** 2 * t * p1[0] + 3 * (1 - t) * t ** 2 * p2[0] + t ** 3 * p3[0]
            y = (1 - t) ** 3 * p0[1] + 3 * (1 - t) ** 2 * t * p1[1] + 3 * (1 - t) * t ** 2 * p2[1] + t ** 3 * p3[1]
            pts.append(((x - 50) / 50, -(y - 55) / 50, 0))
    me = bpy.data.meshes.new(name)
    me.from_pydata(pts, [], [list(range(len(pts)))])
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    so = ob.modifiers.new("S", "SOLIDIFY"); so.thickness = thick; so.offset = 0
    bv = ob.modifiers.new("B", "BEVEL"); bv.width = 0.018; bv.segments = 4
    tr = ob.modifiers.new("T", "TRIANGULATE")
    return ob


def celluloid(kind):
    m, n, l, p = mat("Cel_" + kind)
    tc = n.new("ShaderNodeTexCoord")
    nz = n.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = {"tortoise": 3.2, "pearloid": 1.6, "cherry": 2.0, "mint": 1.8, "amber": 2.4, "onyx": 1.4}[kind]
    nz.inputs["Detail"].default_value = 6; nz.inputs["Distortion"].default_value = {"tortoise": 1.2, "pearloid": 4.0, "cherry": 2.0, "mint": 3.5, "amber": 1.8, "onyx": 4.5}[kind]
    l.new(tc.outputs["Object"], nz.inputs[0])
    ramp = n.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    stops = {
        "tortoise": [(0.3, "#1A0C06"), (0.45, "#5A2A0E"), (0.58, "#B8641E"), (0.68, "#E79A3A"), (0.8, "#3A1A0A")],
        "pearloid": [(0.3, "#F4EEE6"), (0.42, "#D9C2D6"), (0.52, "#FFFFFF"), (0.62, "#C3CCDD"), (0.72, "#EADBC9"), (0.82, "#F7F2EC")],
        "cherry": [(0.3, "#5E0612"), (0.5, "#B5142C"), (0.62, "#D7263D"), (0.8, "#8A0C1E")],
        "mint": [(0.3, "#E9FBF5"), (0.45, "#33BFA0"), (0.6, "#BDF0E2"), (0.8, "#1F9C82")],
        "amber": [(0.3, "#5E3004"), (0.46, "#B8691A"), (0.58, "#E0942F"), (0.7, "#9A520C"), (0.84, "#4A2604")],
        "onyx": [(0.3, "#0E0C16"), (0.5, "#1E1B2E"), (0.6, "#4A4466"), (0.68, "#1E1B2E"), (0.84, "#08070D")],
    }[kind]
    cr.elements[0].position, cr.elements[0].color = stops[0][0], hexrgb(stops[0][1])
    cr.elements[1].position, cr.elements[1].color = stops[-1][0], hexrgb(stops[-1][1])
    for pos, col in stops[1:-1]:
        e = cr.elements.new(pos); e.color = hexrgb(col)
    l.new(nz.outputs["Fac"], ramp.inputs[0])
    l.new(ramp.outputs[0], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.28
    p.inputs["Coat Weight"].default_value = 0.55
    p.inputs["Coat Roughness"].default_value = 0.05
    if kind == "tortoise":
        p.inputs["Transmission Weight"].default_value = 0.25
    if kind == "pearloid":
        p.inputs["Sheen Weight"].default_value = 0.6
    return m


def pick_still_scene(kind, res=(300, 300)):
    s = reset(res=res, frames=1, samples=64, transparent=True, view="AgX")
    world((1, 1, 1, 1), 0.55)
    ob = pick_mesh("Pick")
    assign(ob, celluloid(kind))
    ob.rotation_euler = (math.radians(8), math.radians(-6), math.radians(-8))
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, -0.06))
    gp = bpy.context.active_object; gp.is_shadow_catcher = True
    camera((0, -0.4, 6), (0, 0.02, 0), ortho=2.5)
    area_light("Key", (-4.2, -1.2, 2.4), (math.radians(20), math.radians(-60), 0), 1.4, 520)
    area_light("Fill", (3.5, -2.5, 3.0), (math.radians(40), math.radians(45), 0), 2.0, 140)
    area_light("Glint", (2.5, 2.5, 3), (math.radians(-35), math.radians(35), 0), 0.5, 60)
    return s, ob


KINDS = ("tortoise", "cherry", "mint", "pearloid", "amber", "onyx")  # one per course level, in order


def pick_badges():
    for kind in KINDS:
        s, ob = pick_still_scene(kind)
        render_still(os.path.join(OUT, f"pick_{kind}.png"))


def pick_level(kind="tortoise"):
    s, ob = pick_still_scene(kind, res=(560, 560))
    s.frame_end = 60
    s.cycles.samples = 32
    ob.scale = (1.0, 1.0, 1.0)
    # spin in from above-right, flip twice, land flat with a small bounce
    keys = [(1, (1.9, 1.7, 1.6), (math.radians(60), math.radians(-30), math.radians(70)), 0.55),
            (14, (0.7, 0.6, 1.0), (math.radians(250), math.radians(-12), math.radians(30)), 0.8),
            (28, (0.05, 0.08, 0.25), (math.radians(380), math.radians(-4), math.radians(-4)), 1.0),
            (36, (0.0, 0.0, 0.0), (math.radians(366), math.radians(-3), math.radians(-8)), 1.0),
            (42, (0.0, 0.0, 0.05), (math.radians(370), math.radians(-6), math.radians(-8)), 1.0),
            (48, (0.0, 0.0, 0.0), (math.radians(368), math.radians(-6), math.radians(-8)), 1.0)]
    for f, loc, rot, sc in keys:
        ob.location = loc; ob.keyframe_insert("location", frame=f)
        ob.rotation_euler = rot; ob.keyframe_insert("rotation_euler", frame=f)
        ob.scale = (sc, sc, sc); ob.keyframe_insert("scale", frame=f)
    gl = bpy.data.objects["Glint"]
    for f, x in [(36, 2.5), (60, -2.0)]:
        gl.location[0] = x; gl.keyframe_insert("location", index=0, frame=f)
    if PREVIEW:
        for k in (10, 24, 50):
            s.frame_set(k); render_still(os.path.join(OUT, f"prev_pick_{k}.png"))
    else:
        render_anim(f"level_{kind}")


if SCENE == "badges":
    pick_badges()
elif SCENE == "pick":
    pick_level(args[1] if len(args) > 1 and args[1] in KINDS else "tortoise")
