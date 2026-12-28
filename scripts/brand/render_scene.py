"""Render the README banner scene with Blender: two doors of smoked glass stand open on a wet plain in the morning mist, a giant screen lit between them.

The screen has the shape of large-format film: 1.43 wide to 1 high, and curved towards the viewer at its sides.

    python scripts/brand/render_scene.py <out.png> [--width 2560] [--samples 192] [--shape banner|social]

Needs Blender's Python module (`pip install bpy --extra-index-url https://download.blender.org/pypi/`) in an
environment of its own. The film on the screen is drawn here too, so no outside artwork is used.

The name is not part of this render. To finish the two pictures in docs/assets, from the repository root (the four
numbers are the "screen" line this script prints):

    python scripts/brand/render_scene.py banner.png --samples 96
    node scripts/brand/render_brand.mjs --scene banner.png named.png 0.4528 0.2784 0.8018 0.8569
    python -c "from PIL import Image; Image.open('named.png').convert('RGB').save('docs/assets/banner.webp', quality=90, method=6)"

    python scripts/brand/render_scene.py social.png --shape social --width 1280 --samples 96
    node scripts/brand/render_brand.mjs --scene social.png named.png 0.4528 0.3130 0.8018 0.8012
    python -c "from PIL import Image; Image.open('named.png').convert('RGB').save('docs/assets/social-preview.jpg', quality=92, optimize=True)"
"""

import argparse
import math

import bpy
import numpy as np
from mathutils import Vector

SHAPES = {"banner": 1080 / 2560, "social": 0.5}
SCREEN_W, SCREEN_H, SCREEN_FOOT, SCREEN_CURVE = 34.0, 34.0 / 1.43, 0.8, 4.5
DOOR_W, DOOR_H, DOOR_D, DOOR_ANGLE = 9.5, 26.5, 0.7, 58.0

parser = argparse.ArgumentParser()
parser.add_argument("out")
parser.add_argument("--width", type=int, default=2560)
parser.add_argument("--samples", type=int, default=192)
parser.add_argument("--shape", choices=SHAPES, default="banner")
args = parser.parse_args()

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def linear(value):
    channels = [int(value[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels) + (1.0,)


def principled(name, colour, roughness, **inputs):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = linear(colour)
    shader.inputs["Roughness"].default_value = roughness
    for key, value in inputs.items():
        shader.inputs[key.replace("_", " ")].default_value = value
    return mat


def emission(name, colour, strength):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.clear()
    emit, out = nodes.new("ShaderNodeEmission"), nodes.new("ShaderNodeOutputMaterial")
    emit.inputs["Color"].default_value, emit.inputs["Strength"].default_value = linear(colour), strength
    mat.node_tree.links.new(emit.outputs[0], out.inputs["Surface"])
    return mat


def box(name, size, place, mat, turn=0.0, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=place, rotation=(0, 0, math.radians(turn)))
    obj = bpy.context.object
    obj.name, obj.scale = name, size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        soft = obj.modifiers.new("bevel", "BEVEL")
        soft.width, soft.segments = bevel, 3
    return obj


def film():
    """The picture on the screen: the sun breaks over the edge of a planet. Its night side keeps the foot dark for the letters."""
    wide, high = 2048, round(2048 / 1.43)
    x, y = np.meshgrid(np.linspace(0, 1.43, wide), np.linspace(0, 1, high))
    radius, sun_x = 2.3, 0.98
    centre_x, centre_y = 0.62, 0.50 - radius
    sun_y = centre_y + math.sqrt(radius ** 2 - (sun_x - centre_x) ** 2) + 0.004
    above = np.hypot(x - centre_x, y - centre_y) - radius
    away = np.hypot(x - sun_x, y - sun_y)
    lit = np.exp(-away * 1.5)  # the air is brightest near the sun
    space = above > 0

    air = np.where(space, np.exp(-np.maximum(above, 0) / 0.055), np.exp(np.minimum(above, 0) / 0.03) * 0.8)
    rim = np.exp(-np.abs(above) / 0.0045)
    picture = air[..., None] * lit[..., None] * np.array([0.05, 0.30, 0.74]) + rim[..., None] * lit[..., None] * np.array([0.9, 1.5, 2.1])
    # Clouds and sea on the night side, only just caught by the light
    bands = sum(np.sin(x * fx + 2.1 * np.sin(y * fy + k) + k * 1.7) / (k + 1) for k, (fx, fy) in enumerate(((7, 23), (15, 41), (31, 67), (57, 97))))
    clouds = np.clip(bands * 0.5 + 0.15, 0, 1) * np.exp(np.minimum(above, 0) / 0.10) * lit
    picture += np.where(space, 0, clouds)[..., None] * np.array([0.10, 0.22, 0.38])
    picture += np.where(space, 0.0, 1.0)[..., None] * np.array([0.0008, 0.0030, 0.0085])
    # Stars, then the sun with a soft halo and one long flare
    chance = np.random.default_rng(143)
    stars = np.zeros_like(x)
    for row, column, light in zip(chance.integers(0, high - 2, 420), chance.integers(0, wide - 2, 420), chance.random(420) ** 4):
        stars[row:row + 2, column:column + 2] = 0.12 + light
    picture += (stars * (above > 0.09) * np.clip(away * 1.8, 0, 1))[..., None] * np.array([0.75, 0.88, 1.0])
    disc = 1 / (1 + np.exp(np.clip((away - 0.030) * 420, -50, 50))) * np.where(space, 1.0, 0.25)
    halo = np.exp(-away * 17) * 1.2 + np.exp(-away * 5.0) * 0.07
    flare = np.exp(-np.abs(y - sun_y) / 0.004) * np.exp(-np.abs(x - sun_x) * 5.0) * 0.45
    picture += disc[..., None] * np.array([5.0, 5.0, 4.8]) + halo[..., None] * np.array([0.42, 0.68, 1.0]) + flare[..., None] * np.array([0.35, 0.65, 1.0])

    image = bpy.data.images.new("film", wide, high, float_buffer=True)
    image.colorspace_settings.name = "Linear Rec.709"
    image.pixels.foreach_set(np.dstack([picture, np.ones_like(x)]).astype(np.float32).ravel())
    image.pack()
    mat = emission("film", "#ffffff", 1.7)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shown = nodes.new("ShaderNodeTexImage")
    shown.image = image
    links.new(shown.outputs["Color"], nodes["Emission"].inputs["Color"])
    return mat


def curved(name, grow, back, mat):
    """A sheet bent like the wall of a giant cinema: its sides come towards us. `grow` adds a margin all around."""
    steps = 64
    verts, faces, shares = [], [], []
    for i in range(steps + 1):
        u = i / steps
        x = -grow + u * (SCREEN_W + 2 * grow)
        y = back + SCREEN_CURVE * (1 - (2 * u - 1) ** 2)
        verts += [(x, y, SCREEN_FOOT - grow), (x, y, SCREEN_FOOT + SCREEN_H + grow)]
        shares += [(u, 0), (u, 1)]
    for i in range(steps):
        faces.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    layer = mesh.uv_layers.new()
    for loop in mesh.loops:
        layer.data[loop.index].uv = shares[loop.vertex_index]
    mesh.materials.append(mat)
    scene.collection.objects.link(bpy.data.objects.new(name, mesh))


def ground():
    bpy.ops.mesh.primitive_plane_add(size=1600)
    mat = principled("ground", "#101416", 0.06, Specular_IOR_Level=0.7)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes["Principled BSDF"]
    where = nodes.new("ShaderNodeNewGeometry").outputs["Position"]
    stretch = nodes.new("ShaderNodeVectorMath")
    stretch.operation = "MULTIPLY"
    stretch.inputs[1].default_value = (0.35, 1.6, 1)
    links.new(where, stretch.inputs[0])

    def noise(scale, detail):
        made = nodes.new("ShaderNodeTexNoise")
        made.inputs["Scale"].default_value, made.inputs["Detail"].default_value = scale, detail
        links.new(stretch.outputs[0], made.inputs["Vector"])
        return made.outputs[0]

    pools = nodes.new("ShaderNodeMapRange")
    for key, value in {"From Min": 0.44, "From Max": 0.58, "To Min": 0.42, "To Max": 0.045}.items():
        pools.inputs[key].default_value = value
    links.new(noise(0.055, 4), pools.inputs["Value"])
    links.new(pools.outputs[0], shader.inputs["Roughness"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.10, 0.12
    links.new(noise(1.3, 6), bump.inputs["Height"])
    links.new(bump.outputs[0], shader.inputs["Normal"])
    bpy.context.object.data.materials.append(mat)


def hills():
    """Two far ridges, paler with distance. The haze does the rest."""
    for distance, height, seed, colour in ((210, 9, 0.4, "#1a2023"), (330, 22, 2.1, "#2a3236")):
        points = 240
        verts = []
        for i in range(points):
            x = (i / (points - 1) - 0.5) * 900
            z = height * (0.55 + 0.28 * math.sin(x * 0.011 + seed) + 0.17 * math.sin(x * 0.031 + seed * 3) + 0.05 * math.sin(x * 0.09 + seed))
            verts += [(x, distance, -1), (x, distance, max(z, 0))]
        faces = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(points - 1)]
        mesh = bpy.data.meshes.new("hills")
        mesh.from_pydata(verts, [], faces)
        mesh.materials.append(principled("hills", colour, 1.0))
        scene.collection.objects.link(bpy.data.objects.new("hills", mesh))


def person(place):
    """A long coat, shoulders and a head: only ever a small silhouette that gives the doors their size."""
    coat = principled("coat", "#05070a", 0.9)
    base = Vector(place)

    def part(start, end, low, high, depth=1.0):
        a, b = Vector(start), Vector(end)
        bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=low, radius2=high, depth=(b - a).length, location=base + (a + b) / 2)
        obj = bpy.context.object
        obj.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
        obj.scale = (1, depth, 1)
        obj.data.materials.append(coat)

    part((0, 0, 0.42), (0, 0, 1.05), 0.27, 0.18, 0.7)
    part((0, 0, 1.05), (0, 0, 1.42), 0.18, 0.25, 0.6)
    part((0, 0, 1.42), (0, 0, 1.54), 0.25, 0.07, 0.6)
    part((0, 0, 1.5), (0, 0, 1.62), 0.06, 0.06)
    for side in (-1, 1):
        part((side * 0.1, 0, 0), (side * 0.09, 0, 0.5), 0.06, 0.09)
        part((side * 0.3, 0, 0.78), (side * 0.23, 0, 1.42), 0.045, 0.075)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.115, location=base + Vector((0, 0, 1.72)))
    bpy.context.object.scale = (0.85, 0.95, 1.12)
    bpy.context.object.data.materials.append(coat)


def sky():
    """Grey morning mist, brightest low on the right where the sun stands behind it."""
    world = scene.world = bpy.data.worlds.new("morning")
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    ray = nodes.new("ShaderNodeTexCoord").outputs["Generated"]
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(ray, split.inputs[0])
    ramp = nodes.new("ShaderNodeValToRGB")
    stops = ramp.color_ramp.elements
    stops[0].position, stops[0].color = 0.0, linear("#a9b3b5")
    stops[1].position, stops[1].color = 0.45, linear("#2f393e")
    middle = stops.new(0.16)
    middle.color = linear("#7a868a")
    links.new(split.outputs["Z"], ramp.inputs[0])

    facing = nodes.new("ShaderNodeVectorMath")
    facing.operation = "DOT_PRODUCT"
    facing.inputs[1].default_value = Vector((0.42, 1.0, 0.13)).normalized()
    links.new(ray, facing.inputs[0])
    glow = nodes.new("ShaderNodeMapRange")
    glow.interpolation_type = "SMOOTHERSTEP"
    for key, value in {"From Min": 0.80, "From Max": 1.0, "To Min": 0.95, "To Max": 2.7}.items():
        glow.inputs[key].default_value = value
    links.new(facing.outputs["Value"], glow.inputs["Value"])
    links.new(ramp.outputs[0], nodes["Background"].inputs["Color"])
    links.new(glow.outputs[0], nodes["Background"].inputs["Strength"])


def haze():
    mat = bpy.data.materials.new("haze")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.clear()
    scatter, out = nodes.new("ShaderNodeVolumeScatter"), nodes.new("ShaderNodeOutputMaterial")
    scatter.inputs["Density"].default_value, scatter.inputs["Anisotropy"].default_value = 0.0046, 0.6
    mat.node_tree.links.new(scatter.outputs[0], out.inputs["Volume"])
    box("haze", (1200, 1200, 60), (0, 0, 29.9), mat)


def main():
    ground()
    hills()
    sky()
    haze()
    person((-8.2, -50.0, 0))

    left = Vector((0, 0, SCREEN_FOOT))
    curved("frame", 0.3, 0.15, principled("frame", "#05080d", 0.4))
    curved("screen", 0.0, 0.0, film())

    # The doors, hinged at the sides of the screen and swung open towards us, with light along the hinge
    leaf = principled("door", "#8d9aa1", 0.06, Transmission_Weight=0.92, IOR=1.3, Coat_Weight=0.5, Coat_Roughness=0.04)
    light = emission("edge", "#4a9fd8", 7.0)
    for hinge, side in ((-0.9, -1), (SCREEN_W + 0.9, 1)):
        a = math.radians(DOOR_ANGLE)
        middle = Vector((hinge + side * math.cos(a) * DOOR_W / 2, -math.sin(a) * DOOR_W / 2, DOOR_H / 2))
        box("door", (DOOR_W, DOOR_D, DOOR_H), middle, leaf, turn=-side * DOOR_ANGLE, bevel=0.08)
        box("edge", (0.16, 0.16, DOOR_H - 0.8), (hinge - side * 0.25, -0.35, DOOR_H / 2), light)

    lens = bpy.data.cameras.new("camera")
    camera = scene.camera = bpy.data.objects.new("camera", lens)
    scene.collection.objects.link(camera)
    lens.sensor_width, lens.lens, lens.clip_end = 36, 34, 3000
    camera.location = (4.6, -92.0, 3.0)
    camera.rotation_euler = (math.radians(90), 0, 0)
    ratio = SHAPES[args.shape]
    lens.shift_y = 0.128

    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            if any(d.type == kind for d in prefs.devices):
                for device in prefs.devices:
                    device.use = device.type == kind
                scene.cycles.device = "GPU"
                break
        except TypeError:
            continue
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces, scene.cycles.transmission_bounces, scene.cycles.volume_bounces = 8, 8, 1
    scene.render.resolution_x, scene.render.resolution_y = args.width, round(args.width * ratio)
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.2
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_depth = "16"
    scene.render.filepath = str(bpy.path.abspath(args.out))

    # Where the screen lands in the picture, as shares of its width and height (used to place the letters)
    bpy.context.view_layer.update()
    from bpy_extras.object_utils import world_to_camera_view
    corners = [world_to_camera_view(scene, camera, left + Vector(offset)) for offset in ((0, 0, 0), (SCREEN_W, 0, SCREEN_H))]
    print("screen", *(f"{v:.4f}" for v in (corners[0].x, 1 - corners[1].y, corners[1].x, 1 - corners[0].y)), scene.cycles.device)
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
