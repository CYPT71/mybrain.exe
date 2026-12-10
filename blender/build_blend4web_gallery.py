# Compatible with Blender 2.79 / Python 3.5.
# GLSL remains available as source; previews are baked images, not live WebGL materials.
import bpy
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
manifest = json.loads((ROOT / 'shader-manifest.json').read_text())
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)


def flat_material(name, color):
    material = bpy.data.materials.new(name)
    material.diffuse_color = color
    material.use_shadeless = True
    return material


def text_label(body, location, size, material):
    curve = bpy.data.curves.new(body, 'FONT')
    curve.body = body
    curve.size = size
    obj = bpy.data.objects.new(body, curve)
    bpy.context.scene.objects.link(obj)
    obj.location = location
    obj.data.materials.append(material)


def preview_material(name):
    # Extract frame 16 from the packed 4-by-6 atlas generated on Blender 5.2.
    atlas = bpy.data.images.load(str(ROOT / 'textures' / (name + '.png')))
    width, height = 256, 160
    column, row = 3, 3
    pixels = list(atlas.pixels)
    frame = []
    for y in range(height):
        start = ((row * height + y) * atlas.size[0] + column * width) * 4
        frame.extend(pixels[start:start + width * 4])
    image = bpy.data.images.new(name, width=width, height=height, alpha=True)
    image.pixels[:] = frame
    image.filepath_raw = str(ROOT / 'previews-279' / (name + '.png'))
    image.file_format = 'PNG'
    image.save()
    image.pack(as_png=True)
    bpy.data.images.remove(atlas)
    texture = bpy.data.textures.new(name, type='IMAGE')
    texture.image = image
    material = flat_material('GLSL preview - ' + name, (1, 1, 1))
    slot = material.texture_slots.add()
    slot.texture = texture
    slot.texture_coords = 'UV'
    material['preview_type'] = 'Baked original GLSL frame; editable source in Text Editor'
    return material


(ROOT / 'previews-279').mkdir(exist_ok=True)
for source in sorted((ROOT / 'sources').glob('*.glsl')):
    text = bpy.data.texts.new(source.name)
    text.write(source.read_text())
    text.use_fake_user = True
white = flat_material('Titles', (0.88, 0.92, 0.98))
muted = flat_material('Captions', (0.35, 0.48, 0.64))
text_label('MYBRAIN.EXE / GLSL', (-6.35, 5.65, 0.05), 0.56, white)
text_label('Blend4Web 18.05 / Blender 2.79 / 16 original sources', (-6.3, 5.15, 0.05), 0.23, muted)
for index, program in enumerate(manifest['programs']):
    name = program['shader']
    material = preview_material(name)
    x, y = (index % 3 - 1) * 4.35, (1 - index // 3) * 3.55
    bpy.ops.mesh.primitive_plane_add(radius=1, location=(x, y, 0))
    plane = bpy.context.object
    plane.name = program['object']
    plane.scale = (1.95, 1.22, 1)
    plane.data.materials.append(material)
    plane['fragment_source'] = name + '.frag.glsl'
    plane['vertex_source'] = program['vertex'] + '.vert.glsl'
    text_label('{:02d}  {}'.format(index + 1, program['object']), (x - 1.94, y - 1.65, 0.03), 0.21, white)
    text_label(name, (x - 1.94, y - 1.95, 0.03), 0.17, muted)
text_label('Original GLSL: Text Editor. These are baked previews.', (-6.3, -6.05, 0.05), 0.22, muted)
text_label('Animated 24-frame gallery: open mybrain-shaders.blend in Blender 5.2.', (-6.3, -6.42, 0.05), 0.16, muted)
scene = bpy.context.scene
scene.render.engine = 'BLEND4WEB'
scene.render.resolution_x = 1600
scene.render.resolution_y = 1400
scene.render.resolution_percentage = 100
scene.world.horizon_color = (0.02, 0.025, 0.04)
bpy.ops.object.camera_add(location=(0, -0.3, 20))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 15
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.region_3d.view_perspective = 'CAMERA'
            area.spaces.active.viewport_shade = 'MATERIAL'
            area.spaces.active.show_only_render = True
instructions = '''MYBRAIN.EXE / Blend4Web 18.05 / Blender 2.79b
16 sources GLSL originales dans Text Editor ; 9 aperçus fixes embarqués.
Les aperçus sont des images rendues à partir du GLSL, pas des shaders GLSL exécutés par Blend4Web.
Pour les aperçus animés, ouvrir mybrain-shaders.blend avec Blender 5.2.
Exporter cette galerie : File > Export > Blend4Web (.html).
'''
text = bpy.data.texts.new('00 - LIRE MOI')
text.write(instructions)
text.use_fake_user = True
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'mybrain-shaders-blend4web-279.blend'))
html_path = ROOT / 'mybrain-shaders-blend4web.html'
result = bpy.ops.export_scene.b4w_html(filepath=str(html_path), do_autosave=False, save_export_path=False)
assert 'FINISHED' in result and html_path.exists(), 'HTML export failed'
print('BLEND4WEB_GALLERY_COMPLETE', str(html_path))
