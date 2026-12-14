import bpy, math, sys, os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")


def hexrgb(h, a=1.0):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, a)


def reset(res=(640, 640), frames=60, fps=30, samples=32, transparent=False, view="Standard"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.use_adaptive_sampling = True
    s.render.resolution_x, s.render.resolution_y = res
    s.render.resolution_percentage = 100
    s.frame_start, s.frame_end = 1, frames
    s.render.fps = fps
    s.render.film_transparent = transparent
    s.view_settings.view_transform = view
    s.view_settings.look = "None"
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    s.cycles.max_bounces = 6
    w = bpy.data.worlds.new("W")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.02, 0.02, 0.02, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    return s


def world(color, strength=1.0):
    w = bpy.context.scene.world
    w.node_tree.nodes["Background"].inputs[0].default_value = color
    w.node_tree.nodes["Background"].inputs[1].default_value = strength


def camera(loc, target, lens=50, ortho=None):
    cam = bpy.data.cameras.new("Cam")
    if ortho:
        cam.type = "ORTHO"
        cam.ortho_scale = ortho
    cam.lens = lens
    o = bpy.data.objects.new("Cam", cam)
    bpy.context.collection.objects.link(o)
    o.location = loc
    t = bpy.data.objects.new("Target", None)
    bpy.context.collection.objects.link(t)
    t.location = target
    c = o.constraints.new("TRACK_TO")
    c.target = t
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    bpy.context.scene.camera = o
    return o, t


def area_light(name, loc, rot, size, energy, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, "AREA")
    l.size = size
    l.energy = energy
    l.color = color
    o = bpy.data.objects.new(name, l)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = rot
    return o


def sun(name, rot, energy, angle=0.02, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, "SUN")
    l.energy = energy
    l.angle = angle
    l.color = color
    o = bpy.data.objects.new(name, l)
    bpy.context.collection.objects.link(o)
    o.rotation_euler = rot
    return o


def mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes["Principled BSDF"]


def rosewood(name="Rosewood", dark="#160D0A", light="#3E261B", scale=6.0):
    m, n, l, p = mat(name)
    tc = n.new("ShaderNodeTexCoord")
    mp = n.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (0.25, 4.0, 1.0)
    noise = n.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.0
    noise.inputs["Detail"].default_value = 6.0
    wave = n.new("ShaderNodeTexWave")
    wave.inputs["Scale"].default_value = scale
    wave.inputs["Distortion"].default_value = 9.0
    wave.inputs["Detail"].default_value = 4.0
    wave.inputs["Detail Scale"].default_value = 1.5
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = hexrgb(dark)
    ramp.color_ramp.elements[1].color = hexrgb(light)
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[1].position = 0.95
    l.new(tc.outputs["Object"], mp.inputs[0])
    l.new(mp.outputs[0], wave.inputs[0])
    l.new(mp.outputs[0], noise.inputs[0])
    mix = n.new("ShaderNodeMix")
    mix.data_type = "FLOAT"
    mix.inputs[0].default_value = 0.35
    l.new(wave.outputs["Fac"], mix.inputs[2])
    l.new(noise.outputs["Fac"], mix.inputs[3])
    l.new(mix.outputs[0], ramp.inputs[0])
    l.new(ramp.outputs[0], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.5
    bump = n.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    l.new(mix.outputs[0], bump.inputs["Height"])
    l.new(bump.outputs[0], p.inputs["Normal"])
    return m


def abalone(name="Pearl", base_a="#F3EFE6", base_b="#BFE9E0", film=True):
    m, n, l, p = mat(name)
    tc = n.new("ShaderNodeTexCoord")
    mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (0.9, 1.4, 0.9)
    l.new(tc.outputs["Object"], mp.inputs[0])
    wave = n.new("ShaderNodeTexNoise")
    wave.inputs["Scale"].default_value = 2.2; wave.inputs["Distortion"].default_value = 3.5
    wave.inputs["Detail"].default_value = 3.0; wave.inputs["Roughness"].default_value = 0.6
    l.new(mp.outputs[0], wave.inputs[0])
    wv2 = n.new("ShaderNodeMath"); wv2.operation = "FRACT"
    wm = n.new("ShaderNodeMath"); wm.operation = "MULTIPLY"; wm.inputs[1].default_value = 2.0
    l.new(wave.outputs["Fac"], wm.inputs[0]); l.new(wm.outputs[0], wv2.inputs[0])
    vor = n.new("ShaderNodeTexVoronoi"); vor.inputs["Scale"].default_value = 22.0
    l.new(mp.outputs[0], vor.inputs[0])
    ramp = n.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0; cr.elements[0].color = hexrgb("#E4EAE3")
    cr.elements[1].position = 1.0; cr.elements[1].color = hexrgb("#E4EAE3")
    for pos, col in [(0.18, "#3FA98F"), (0.34, "#9ED8CB"), (0.5, "#6C7FD6"), (0.64, "#D9A7C8"), (0.8, "#E8D9A0")]:
        e = cr.elements.new(pos); e.color = hexrgb(col)
    l.new(wv2.outputs[0], ramp.inputs[0])
    l.new(ramp.outputs[0], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.18
    p.inputs["Coat Weight"].default_value = 0.35
    p.inputs["Coat Roughness"].default_value = 0.03
    if film:
        mr = n.new("ShaderNodeMapRange")
        mr.inputs["To Min"].default_value = 280.0
        mr.inputs["To Max"].default_value = 820.0
        l.new(wv2.outputs[0], mr.inputs["Value"])
        l.new(mr.outputs[0], p.inputs["Thin Film Thickness"])
        p.inputs["Thin Film IOR"].default_value = 1.5
    bump = n.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.12
    mix = n.new("ShaderNodeMath"); mix.operation = "ADD"
    l.new(vor.outputs["Distance"], mix.inputs[0]); l.new(wv2.outputs[0], mix.inputs[1])
    l.new(mix.outputs[0], bump.inputs["Height"])
    l.new(bump.outputs[0], p.inputs["Normal"])
    return m


def nickel(name="Nickel"):
    m, n, l, p = mat(name)
    p.inputs["Base Color"].default_value = hexrgb("#C9CCD1")
    p.inputs["Metallic"].default_value = 1.0
    p.inputs["Roughness"].default_value = 0.22
    return m


def assign(obj, m):
    obj.data.materials.clear()
    obj.data.materials.append(m)


def key(obj, path, frame, value, interp=None):
    setattr_path(obj, path, value)
    obj.keyframe_insert(data_path=path, frame=frame)


def setattr_path(obj, path, value):
    setattr(obj, path, value)


def set_interp(obj, kind="BEZIER", easing=None):
    ad = obj.animation_data
    if not ad or not ad.action:
        return
    for fc in ad.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = kind
            if easing:
                kp.easing = easing


def render_anim(tag):
    s = bpy.context.scene
    d = os.path.join(OUT, tag)
    os.makedirs(d, exist_ok=True)
    s.render.filepath = os.path.join(d, "f_")
    bpy.ops.render.render(animation=True)


def render_still(path):
    s = bpy.context.scene
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
