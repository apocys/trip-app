"""Render the supplied 3D model into an opaque native icon; never execute asset scripts."""
import bpy
from pathlib import Path
repo = Path(__file__).resolve().parents[3]
bpy.ops.wm.open_mainfile(filepath=str(repo / 'design/mascot/mascot-kit/model/mascot.blend'))
scene = bpy.context.scene
scene.frame_set(1)
scene.render.resolution_x = 1024
scene.render.resolution_y = 1024
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.film_transparent = True
scene.render.filepath = str(repo / 'native/ios/Miloroute/Assets.xcassets/AppIcon.appiconset/AppIcon.png')
tree = bpy.data.node_groups.new('Miloroute Native Icon', 'CompositorNodeTree')
scene.compositing_node_group = tree
tree.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
nodes = tree.nodes
render = nodes.new('CompositorNodeRLayers')
background = nodes.new('CompositorNodeRGB')
background.outputs[0].default_value = (0.045, 0.145, 0.095, 1)
over = nodes.new('CompositorNodeAlphaOver')
over.inputs['Factor'].default_value = 1
output = nodes.new('NodeGroupOutput')
tree.links.new(background.outputs[0], over.inputs['Background'])
tree.links.new(render.outputs['Image'], over.inputs['Foreground'])
tree.links.new(over.outputs[0], output.inputs[0])
bpy.ops.render.render(write_still=True)
