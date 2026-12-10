"""Crée une galerie Blender en exécutant les GLSL originaux sur le GPU.

Lancer avec Blender 5.2 :
  blender --background --factory-startup --python build_shader_gallery.py
Les animations sont échantillonnées dans des textures atlas embarquées.
"""
from pathlib import Path
import bpy
import gpu
import hashlib
import json
import math
import re
import shutil
import numpy as np
from mathutils import Matrix
from gpu_extras.batch import batch_for_shader

OUTPUT = Path(__file__).resolve().parent
SOURCE = OUTPUT.parent / "theme" / "assets" / "glsl"
WIDTH, HEIGHT = 256, 160
COLUMNS, ROWS = 4, 6
FRAME_COUNT = COLUMNS * ROWS
PROGRAMS = [
    ("three-card", "three-card", "Carte métallique", "seconds"),
    ("neural-network", "three-card", "Réseau neuronal", "seconds"),
    ("living-room", "living-room", "Bureau et éclairage", "seconds"),
    ("external-link", "external-link", "Bois et laiton", "seconds"),
    ("material-surface", "material-surface", "Surface de couverture", "milliseconds"),
    ("paper-ball", "paper-ball", "Boule de papier", "milliseconds"),
    ("paper-crumple", "paper-crumple", "Papier froissé", "seconds"),
    ("reader-page-curl", "reader-page-curl", "Page qui se tourne", "milliseconds"),
    ("discard-scene", "external-link", "Corbeille et ombre", "milliseconds"),
]
TYPE_NAMES = {"float": "FLOAT", "vec2": "VEC2", "vec3": "VEC3", "vec4": "VEC4", "mat3": "MAT3", "mat4": "MAT4", "int": "INT", "bool": "BOOL"}
DECLARATION = re.compile(r"\b(uniform|varying|attribute)\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+(\w+)\s*;")


def clean_source(source):
    source = re.sub(r"\bprecision\s+\w+\s+\w+\s*;", "", source)
    source = DECLARATION.sub("", source)
    return source.replace("gl_FragColor", "fragColor")


def compile_program(fragment_name, vertex_name):
    vertex = (SOURCE / f"{vertex_name}.vert.glsl").read_text()
    fragment = (SOURCE / f"{fragment_name}.frag.glsl").read_text()
    uniforms, varyings, attributes = {}, {}, {}
    for kind, data_type, name in DECLARATION.findall(vertex + "\n" + fragment):
        {"uniform": uniforms, "varying": varyings, "attribute": attributes}[kind][name] = data_type
    # Three.js injecte ces attributs et matrices avant la compilation WebGL.
    if vertex_name == "three-card":
        attributes.update(position="vec3", normal="vec3", uv="vec2")
        uniforms.update(projectionMatrix="mat4", modelViewMatrix="mat4", normalMatrix="mat3")
    info = gpu.types.GPUShaderCreateInfo()
    for index, (name, data_type) in enumerate(attributes.items()):
        info.vertex_in(index, TYPE_NAMES[data_type], name)
    if varyings:
        interface = gpu.types.GPUStageInterfaceInfo("mybrain_" + fragment_name.replace("-", "_"))
        for name, data_type in varyings.items():
            interface.smooth(TYPE_NAMES[data_type], name)
        info.vertex_out(interface)
    for name, data_type in uniforms.items():
        info.push_constant(TYPE_NAMES[data_type], name)
    info.fragment_out(0, "VEC4", "fragColor")
    info.vertex_source(clean_source(vertex))
    info.fragment_source(clean_source(fragment))
    shader = gpu.shader.create_from_info(info)

    vertices, uv, indices = [], [], []
    subdivisions = 48
    for y in range(subdivisions + 1):
        for x in range(subdivisions + 1):
            uv.append((x / subdivisions, y / subdivisions))
    for y in range(subdivisions):
        for x in range(subdivisions):
            start = y * (subdivisions + 1) + x
            indices.extend([(start, start + 1, start + subdivisions + 1), (start + 1, start + subdivisions + 2, start + subdivisions + 1)])
    data = {}
    for name, data_type in attributes.items():
        if name == "normal":
            data[name] = [(0.0, 0.0, 1.0)] * len(uv)
        elif name == "uv":
            data[name] = uv
        elif data_type == "vec3":
            data[name] = [(u * 2 - 1, v * 2 - 1, 0.0) for u, v in uv]
        elif vertex_name in ("external-link", "living-room", "paper-crumple"):
            data[name] = [(u * 2 - 1, v * 2 - 1) for u, v in uv]
        else:
            data[name] = uv
    return shader, batch_for_shader(shader, "TRIS", data, indices=indices), uniforms


def uniform_values(index, time_unit):
    seconds = 0.25 + 4.0 * index / (FRAME_COUNT - 1)
    time_value = seconds * (1000 if time_unit == "milliseconds" else 1)
    progress = index / (FRAME_COUNT - 1)
    return {
        "uTime": time_value, "time": seconds,
        "uResolution": (WIDTH, HEIGHT), "resolution": (WIDTH, HEIGHT),
        "uPointer": (0.56, 0.42), "pointer": (0.56, 0.42),
        "uRotation": math.sin(progress * math.tau) * 0.55,
        "uProgress": 0.1 + 0.8 * progress, "uDirection": 1.0,
        "uHover": 0.65, "uTone": (0.62, 0.36, 0.17),
        "uDaylight": 0.8, "uLight": (0.54, 0.28), "hour": 12.0,
        "uBall": (0.40, 0.35), "uTrash": (0.70, 0.78),
        "projectionMatrix": Matrix.Identity(4), "modelViewMatrix": Matrix.Identity(4), "normalMatrix": Matrix.Identity(3),
    }


def bake_atlas(fragment_name, vertex_name, time_unit):
    shader, batch, uniforms = compile_program(fragment_name, vertex_name)
    atlas = np.zeros((HEIGHT * ROWS, WIDTH * COLUMNS, 4), dtype=np.float32)
    offscreen = gpu.types.GPUOffScreen(WIDTH, HEIGHT, format="RGBA8")
    try:
        for index in range(FRAME_COUNT):
            with offscreen.bind():
                framebuffer = gpu.state.active_framebuffer_get()
                background = (0.82, 0.77, 0.65, 1.0) if fragment_name in ("paper-ball", "paper-crumple", "reader-page-curl", "material-surface", "discard-scene") else (0.018, 0.025, 0.042, 1.0)
                framebuffer.clear(color=background)
                gpu.state.depth_test_set("NONE")
                gpu.state.blend_set("ALPHA")
                shader.bind()
                values = uniform_values(index, time_unit)
                for name in uniforms:
                    try:
                        shader.uniform_float(name, values[name])
                    except ValueError:
                        # Le compilateur retire les uniforms déclarés mais inutilisés.
                        pass
                batch.draw(shader)
                pixels = np.array(framebuffer.read_color(0, 0, WIDTH, HEIGHT, 4, 0, "FLOAT"), dtype=np.float32).reshape(HEIGHT, WIDTH, 4)
                row, column = divmod(index, COLUMNS)
                atlas[row * HEIGHT:(row + 1) * HEIGHT, column * WIDTH:(column + 1) * WIDTH] = pixels
                gpu.state.blend_set("NONE")
    finally:
        offscreen.free()
    image = bpy.data.images.new("GLSL Atlas - " + fragment_name, width=WIDTH * COLUMNS, height=HEIGHT * ROWS, alpha=True)
    image.colorspace_settings.name = "sRGB"
    image.pixels.foreach_set(atlas.reshape(-1))
    image.filepath_raw = str(OUTPUT / "textures" / (fragment_name + ".png"))
    image.file_format = "PNG"
    image.save()
    image.pack()
    return image, {"shader": fragment_name, "vertex": vertex_name, "frames": FRAME_COUNT, "resolution": [WIDTH, HEIGHT], "gpu_compiled": True, "pixel_variance": float(atlas[:, :, :3].var()), "time_unit": time_unit}


def animated_material(name, image):
    material = bpy.data.materials.new("GLSL - " + name)
    material.use_nodes = True
    material.use_fake_user = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial"); output.location = (720, 0)
    emission = nodes.new("ShaderNodeEmission"); emission.location = (500, 0)
    texture = nodes.new("ShaderNodeTexImage"); texture.image = image; texture.location = (240, 0); texture.extension = "CLIP"
    uv = nodes.new("ShaderNodeTexCoord"); uv.location = (-640, 0)
    scale = nodes.new("ShaderNodeVectorMath"); scale.operation = "MULTIPLY"; scale.location = (-420, 0)
    scale.inputs[1].default_value = (1 / COLUMNS, 1 / ROWS, 1)
    offset = nodes.new("ShaderNodeCombineXYZ"); offset.location = (-420, -220)
    offset.inputs["X"].driver_add("default_value").driver.expression = f"((frame-1)%{FRAME_COUNT}%{COLUMNS})/{COLUMNS}"
    offset.inputs["Y"].driver_add("default_value").driver.expression = f"floor(((frame-1)%{FRAME_COUNT})/{COLUMNS})/{ROWS}"
    add = nodes.new("ShaderNodeVectorMath"); add.operation = "ADD"; add.location = (-80, 0)
    links.new(uv.outputs["UV"], scale.inputs[0]); links.new(scale.outputs["Vector"], add.inputs[0]); links.new(offset.outputs["Vector"], add.inputs[1])
    links.new(add.outputs["Vector"], texture.inputs["Vector"])
    links.new(texture.outputs["Color"], emission.inputs["Color"]); links.new(emission.outputs[0], output.inputs["Surface"])
    material["preview_type"] = "Original GLSL GPU render baked to 24-frame packed atlas"
    material["edit_source"] = name + ".frag.glsl"
    return material


def solid_material(name, color):
    material = bpy.data.materials.new(name); material.diffuse_color = (*color, 1); material.use_nodes = True
    nodes = material.node_tree.nodes; nodes.clear()
    emission = nodes.new("ShaderNodeEmission"); emission.inputs[0].default_value = (*color, 1)
    output = nodes.new("ShaderNodeOutputMaterial"); material.node_tree.links.new(emission.outputs[0], output.inputs[0])
    return material


def label(text, location, size, material):
    curve = bpy.data.curves.new(text, "FONT"); curve.body = text; curve.size = size
    object = bpy.data.objects.new(text, curve); bpy.context.scene.collection.objects.link(object); object.location = location; object.data.materials.append(material)
    return object


def main():
    OUTPUT.mkdir(exist_ok=True); (OUTPUT / "sources").mkdir(exist_ok=True); (OUTPUT / "textures").mkdir(exist_ok=True)
    bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
    for collection in list(bpy.data.collections):
        if collection.name != "Collection": bpy.data.collections.remove(collection)
    gpu.init()
    manifest = {"blender": bpy.app.version_string, "gpu": gpu.platform.backend_type_get(), "source_directory": str(SOURCE), "originals": [], "programs": [], "limitations": ["Shader source is embedded unchanged; WebGL declarations are adapted only in memory to Blender GPUShaderCreateInfo.", "Previews use chosen sample uniforms and 24 baked frames, not a live GLSL material engine.", "Three.js matrices use identity transforms in this gallery; browser camera, DOM, pointer and physics are not imported.", "Blend4Web 18.05 targets Blender 2.79; it cannot activate in Blender 5.2 because bgl was removed."]}
    for source in sorted(SOURCE.glob("*.glsl")):
        shutil.copy2(source, OUTPUT / "sources" / source.name)
        text = bpy.data.texts.new(source.name); text.write(source.read_text()); text.use_fake_user = True
        manifest["originals"].append({"file": source.name, "sha256": hashlib.sha256(source.read_bytes()).hexdigest()})
    text = bpy.data.texts.new("build_shader_gallery.py"); text.write(Path(__file__).read_text()); text.use_fake_user = True
    white = solid_material("Gallery - titles", (0.88, 0.92, 0.98))
    muted = solid_material("Gallery - captions", (0.35, 0.48, 0.64))
    label("MYBRAIN.EXE / GLSL", (-6.35, 5.65, 0.05), 0.56, white)
    label("9 shader programs / 16 original sources / GPU Metal", (-6.30, 5.15, 0.05), 0.23, muted)
    for index, (fragment, vertex, title, time_unit) in enumerate(PROGRAMS):
        print("BAKING", fragment, flush=True)
        image, record = bake_atlas(fragment, vertex, time_unit)
        material = animated_material(fragment, image)
        x = (index % 3 - 1) * 4.35; y = (1 - index // 3) * 3.55
        collection = bpy.data.collections.new(f"{index + 1:02d} - {fragment}"); bpy.context.scene.collection.children.link(collection)
        bpy.ops.mesh.primitive_plane_add(size=2, location=(x, y, 0)); plane = bpy.context.object
        plane.name = title; plane.scale = (1.95, 1.22, 1); plane.data.materials.append(material)
        for previous in list(plane.users_collection): previous.objects.unlink(plane)
        collection.objects.link(plane)
        plane["fragment_source"] = fragment + ".frag.glsl"; plane["vertex_source"] = vertex + ".vert.glsl"; plane["uniforms"] = json.dumps({key: list(value) if isinstance(value, tuple) else value for key, value in uniform_values(15, time_unit).items() if not isinstance(value, Matrix)})
        label(f"{index+1:02d}  {title}", (x - 1.94, y - 1.65, 0.03), 0.21, white)
        label(fragment, (x - 1.94, y - 1.95, 0.03), 0.17, muted)
        record["material"] = material.name; record["object"] = plane.name; manifest["programs"].append(record)
    label("SPACE: play 24 baked frames. Original GLSL: Text Editor.", (-6.30, -6.05, 0.05), 0.22, muted)
    label("Packed textures / source adapter included / no live WebGL in Blender materials", (-6.30, -6.42, 0.05), 0.16, muted)
    scene = bpy.context.scene; scene.name = "Mybrain - all GLSL shaders"
    scene.render.engine = "BLENDER_EEVEE"; scene.render.resolution_x = 1600; scene.render.resolution_y = 1400; scene.render.resolution_percentage = 100
    scene.render.fps = 6; scene.frame_start = 1; scene.frame_end = FRAME_COUNT; scene.frame_set(16)
    scene.world.color = (0.009, 0.013, 0.022)
    scene.view_settings.view_transform = "Standard"
    bpy.ops.object.camera_add(location=(0, -0.3, 20)); camera = bpy.context.object; camera.name = "Camera - gallery overview"; camera.data.type = "ORTHO"; camera.data.ortho_scale = 15.0; scene.camera = camera
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active; space.region_3d.view_perspective = "CAMERA"; space.shading.type = "MATERIAL"; space.overlay.show_overlays = False
    instructions = """MYBRAIN.EXE - Galerie GLSL\n\nLes 16 fichiers GLSL originaux sont dans Text Editor et dans sources/.\nLes 9 programmes ont été compilés et exécutés par le GPU de Blender.\nChaque matériau contient un atlas animé de 24 images, embarqué dans ce .blend.\nEspace lance la timeline ; F12 rend la vue d'ensemble.\nPour changer les uniforms : modifier uniform_values() dans build_shader_gallery.py et relancer ce script.\nCe sont des rendus GLSL échantillonnés, pas une conversion vers des shaders nodaux natifs.\nLa scène WebGL et ses interactions DOM ne sont pas importées.\nBlend4Web 18.05 est installé mais ne fonctionne pas sur Blender 5.2 : module bgl absent.\n"""
    readme = bpy.data.texts.new("00 - LIRE MOI"); readme.write(instructions); readme.use_fake_user = True
    manifest_text = bpy.data.texts.new("shader-manifest.json"); manifest_text.write(json.dumps(manifest, indent=2)); manifest_text.use_fake_user = True
    (OUTPUT / "shader-manifest.json").write_text(json.dumps(manifest, indent=2))
    (OUTPUT / "README.txt").write_text(instructions)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / "mybrain-shaders.blend"))
    scene.render.filepath = str(OUTPUT / "gallery-preview.png"); bpy.ops.render.render(write_still=True)
    print("GALLERY_COMPLETE", str(OUTPUT / "mybrain-shaders.blend"), flush=True)

if __name__ == "__main__":
    main()
