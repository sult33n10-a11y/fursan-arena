# Strip built-in shields, rims, straps, hip swords and the brigandine mace.
# The game attaches its own weapons and shields to Hand_R and Hand_L.
# Source models: vinish.dev knight set, CC BY 4.0. Modified: weapons and shields removed.
import bpy
import bmesh
import os
import sys
from collections import Counter
from mathutils import Vector
from mathutils.kdtree import KDTree

SRC = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/vinish"
OUT = sys.argv[sys.argv.index("--") + 2] if "--" in sys.argv else "/tmp/vinish/clean"

MODELS = [
    "plate-armour-knight",
    "black-knight",
    "great-helm-knight",
    "brigandine-knight",
    "chain-mail-knight",
]

SHIELD_MODELS = {
    "black-knight",
    "great-helm-knight",
    "brigandine-knight",
    "chain-mail-knight",
}


def centroid(face):
    cs = [v.co for v in face.verts]
    n = len(cs)
    return (
        sum(c.x for c in cs) / n,
        sum(c.y for c in cs) / n,
        sum(c.z for c in cs) / n,
    )


def should_drop(model, mat, bone, c):
    x, y, z = c
    if mat.startswith("Shield") or mat == "Wood_Shaft":
        return True
    # Hip sword, scabbard and mace are skinned to the hips. The blade hangs
    # beside the thigh, so the cutoff reaches down past the knee line.
    if bone == "Hips" and abs(x) > 0.19 and z < 1.30:
        return True
    if bone in {"UpperLeg_L", "UpperLeg_R", "LowerLeg_L", "LowerLeg_R"} and abs(x) > 0.27 and z < 1.02:
        return True
    # Brigandine mace head is plate on the right hand, past the gauntlet.
    if model == "brigandine-knight" and x < -0.62 and z < 1.12 and bone != "Foot_R":
        return True
    # Keep both gauntlets. Shield leather on the hands matches the bare hand.
    if bone in {"Hand_L", "Hand_R", "Foot_L", "Foot_R"}:
        return False
    return False


def face_bone(body, face):
    votes = Counter()
    for vert in face.verts:
        src = body.data.vertices[vert.index]
        if not src.groups:
            continue
        best = max(src.groups, key=lambda g: g.weight)
        votes[body.vertex_groups[best.group].name] += 1
    return votes.most_common(1)[0][0] if votes else ""


def shield_leftovers(body, bm):
    # The bare right arm is the reference. Shield rims and straps on the left
    # forearm sit farther from the mirrored right-arm surface than real armor.
    right = []
    left = []
    for face in bm.faces:
        bone = face_bone(body, face)
        if bone in {"LowerArm_R", "Hand_R"}:
            right.append(face.calc_center_median())
        elif bone in {"LowerArm_L", "Hand_L"}:
            left.append(face)
    if not right:
        return []
    tree = KDTree(len(right))
    for i, point in enumerate(right):
        tree.insert(Vector((-point.x, point.y, point.z)), i)
    tree.balance()
    drop = []
    for face in left:
        point = face.calc_center_median()
        _co, _index, dist = tree.find(point)
        if dist > 0.035:
            drop.append(face)
    return drop


def clean(model):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, model + ".glb"))
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.name == "Icosphere":
            bpy.data.objects.remove(obj, do_unlink=True)
    body = next(o for o in bpy.data.objects if o.type == "MESH")
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bm = bmesh.from_edit_mesh(body.data)
    bm.faces.ensure_lookup_table()
    drop = []
    mesh_groups = body.vertex_groups
    for face in bm.faces:
        mat = body.material_slots[face.material_index].material
        name = mat.name if mat else ""
        votes = Counter()
        for vert in face.verts:
            src = body.data.vertices[vert.index]
            if not src.groups:
                continue
            best = max(src.groups, key=lambda g: g.weight)
            votes[mesh_groups[best.group].name] += 1
        bone = votes.most_common(1)[0][0] if votes else ""
        if should_drop(model, name, bone, centroid(face)):
            drop.append(face)
    if model in SHIELD_MODELS:
        dropped = {face.index for face in drop}
        drop.extend(face for face in shield_leftovers(body, bm) if face.index not in dropped)
    bmesh.ops.delete(bm, geom=drop, context="FACES")
    # drop vertices left with no faces
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bmesh.update_edit_mesh(body.data)
    bpy.ops.object.mode_set(mode="OBJECT")
    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, model + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=dest,
        export_format="GLB",
        export_animations=True,
        export_skins=True,
        export_morph=False,
        export_apply=False,
        export_yup=True,
    )
    print("cleaned", model, "dropped", len(drop), "->", dest, os.path.getsize(dest))


for model in MODELS:
    clean(model)
