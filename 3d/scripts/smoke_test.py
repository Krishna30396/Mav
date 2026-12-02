"""Headless Blender smoke test: build a cube with a PBR material and export USDZ."""
import bpy, os, sys
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "build", "smoke.usdz")
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_cube_add(size=1)
m = bpy.data.materials.new("Test"); m.use_nodes = True
m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.8, 0.5, 0.2, 1)
bpy.context.object.data.materials.append(m)
bpy.ops.wm.usd_export(filepath=out)
print("USDZ_OK", os.path.getsize(out), "bytes")
print("CYCLES_DEVICES", [d.type for d in bpy.context.preferences.addons["cycles"].preferences.get_devices_for_type("CPU")] if "cycles" in bpy.context.preferences.addons else "no cycles addon")
