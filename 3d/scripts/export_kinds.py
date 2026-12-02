"""
Export every procedural furniture piece in the furnishing plan to build/kinds/<item id>.glb
(no rendering). Materials are named "role:<role>" so the web viewer can apply either style.

    blender -b --factory-startup --python export_kinds.py -- <furnish.json>
"""
import bpy, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import furniture_lib as flib  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:]
furnish = json.load(open(args[0], encoding="utf-8"))
only = set(args[1:])
out_dir = os.path.normpath(os.path.join(HERE, "..", "build", "kinds"))
os.makedirs(out_dir, exist_ok=True)

ROLES = sorted({r for s in furnish["styles"].values() for r in s["roles"]})


def role_mats():
    mats = {}
    for r in ROLES:
        m = bpy.data.materials.get("role:" + r) or bpy.data.materials.new("role:" + r)
        mats[r] = m
    return mats


done, failed = 0, []
for item in furnish["furniture"]:
    if "kind" not in item or item.get("skip") or (only and item["id"] not in only):
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try:
        ob = flib.build(item["kind"], dict(item.get("params", {})), role_mats())
    except Exception as e:
        failed.append((item["id"], str(e)))
        continue
    # any material that is not a role material becomes the nearest role by name
    for slot in ob.material_slots:
        if slot.material and not slot.material.name.startswith("role:"):
            n = slot.material.name.lower()
            guess = next((r for r in ROLES if r in n), None)
            if guess:
                slot.material = bpy.data.materials["role:" + guess]
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    path = os.path.join(out_dir, item["id"] + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True,
                              export_materials="EXPORT", export_texcoords=True, export_normals=True,
                              export_apply=True)
    done += 1
    print("EXPORTED", item["id"], os.path.getsize(path))
print("KINDS_DONE", done, "FAILED", failed)
