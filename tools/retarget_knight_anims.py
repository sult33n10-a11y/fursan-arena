# Retarget KayKit combat clips onto the vinish 17-bone knight rig.
# Original vinish Idle, Walk and Run stay. Locomotion aliases used by the game
# are copies of those clips. Combat rotations are copied in armature space
# after a rest-pose correction. Horizontal root motion is dropped; hips keep
# the vertical drop so death and knockdown reach the ground.
import bpy
import json
import os
import struct
import sys
from mathutils import Matrix, Quaternion, Vector

SRC_ANIM = "/agent/repos/fursan-arena/assets/knights/knight.glb"
ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
CLEAN = ARGS[0] if ARGS else "/tmp/vinish/clean"
OUT = ARGS[1] if len(ARGS) > 1 else "/tmp/vinish/anim"
ONLY = ARGS[2] if len(ARGS) > 2 else ""

MODELS = [
    "plate-armour-knight",
    "black-knight",
    "great-helm-knight",
    "brigandine-knight",
    "chain-mail-knight",
]

CREDITS = {
    "plate-armour-knight": '"Plate Armour Knight" by vinish.dev (https://vinish.dev/free-3d-models/knights), CC BY 4.0. Modified: hip sword removed, combat clips retargeted.',
    "black-knight": '"Black Knight" by vinish.dev (https://vinish.dev/free-3d-models/knights), CC BY 4.0. Modified: shield, straps and hip sword removed, combat clips retargeted.',
    "great-helm-knight": '"Great Helm Knight" by vinish.dev (https://vinish.dev/free-3d-models/knights), CC BY 4.0. Modified: shield, straps and hip sword removed, combat clips retargeted.',
    "brigandine-knight": '"Brigandine Knight" by vinish.dev (https://vinish.dev/free-3d-models/knights), CC BY 4.0. Modified: shield, straps and mace removed, combat clips retargeted.',
    "chain-mail-knight": '"Chain Mail Knight" by vinish.dev (https://vinish.dev/free-3d-models/knights), CC BY 4.0. Modified: shield, straps and hip sword removed, combat clips retargeted.',
}

# Combat and reactions. Idle/Walk/Run stay the authored vinish clips.
CLIPS = [
    "2H_Melee_Idle",
    "Walking_Backwards",
    "Running_Strafe_Left",
    "Running_Strafe_Right",
    "Blocking",
    "Block",
    "Block_Hit",
    "1H_Melee_Attack_Chop",
    "1H_Melee_Attack_Stab",
    "1H_Melee_Attack_Slice_Horizontal",
    "1H_Melee_Attack_Slice_Diagonal",
    "2H_Melee_Attack_Chop",
    "2H_Melee_Attack_Stab",
    "2H_Melee_Attack_Slice",
    "2H_Melee_Attack_Spin",
    "2H_Melee_Attack_Spinning",
    "Dodge_Forward",
    "Dodge_Backward",
    "Dodge_Left",
    "Dodge_Right",
    "Hit_A",
    "Hit_B",
    "Lie_Down",
    "Lie_Idle",
    "Lie_StandUp",
    "Death_A",
    "Cheer",
    "Use_Item",
]

BONE_MAP = {
    "hips": "Hips",
    "spine": "Spine",
    "chest": "Chest",
    "head": "Head",
    "upperarm.l": "UpperArm_L",
    "lowerarm.l": "LowerArm_L",
    "hand.l": "Hand_L",
    "upperarm.r": "UpperArm_R",
    "lowerarm.r": "LowerArm_R",
    "hand.r": "Hand_R",
    "upperleg.l": "UpperLeg_L",
    "lowerleg.l": "LowerLeg_L",
    "foot.l": "Foot_L",
    "upperleg.r": "UpperLeg_R",
    "lowerleg.r": "LowerLeg_R",
    "foot.r": "Foot_R",
}
SOURCE_FOR = {dst: src for src, dst in BONE_MAP.items()}


def curves(action):
    found = []
    if action is None:
        return found
    if getattr(action, "layers", None):
        for layer in action.layers:
            for strip in layer.strips:
                for bag in getattr(strip, "channelbags", []):
                    found.extend(list(bag.fcurves))
    if not found and hasattr(action, "fcurves"):
        found.extend(list(action.fcurves))
    return found


def assign(arm, action):
    arm.animation_data_create()
    arm.animation_data.action = action
    slots = getattr(action, "slots", None)
    if hasattr(arm.animation_data, "action_slot") and slots:
        try:
            arm.animation_data.action_slot = slots[0]
        except Exception:
            pass


def world_rot(arm, name):
    pb = arm.pose.bones[name]
    return (arm.matrix_world @ pb.matrix).to_quaternion()


def rest_rot(arm, name):
    bone = arm.data.bones[name]
    return (arm.matrix_world @ bone.matrix_local).to_quaternion()


def world_loc(arm, name):
    pb = arm.pose.bones[name]
    return (arm.matrix_world @ pb.matrix).to_translation()


def set_world_rot(arm, name, quat):
    pb = arm.pose.bones[name]
    desired = quat.to_matrix().to_4x4()
    desired.translation = (arm.matrix_world @ pb.matrix).to_translation()
    pb.matrix = arm.matrix_world.inverted() @ desired
    bpy.context.view_layer.update()


def frame_range(action):
    frames = [kp.co.x for fc in curves(action) for kp in fc.keyframe_points]
    if not frames:
        raise RuntimeError("no keyframes on " + action.name)
    return int(min(frames)), int(max(frames))


def drop_action(name):
    old = bpy.data.actions.get(name)
    if old:
        bpy.data.actions.remove(old)


def copy_action(src, name):
    drop_action(name)
    dup = src.copy()
    dup.name = name
    return dup


def reverse_action(src, name):
    dup = copy_action(src, name)
    frames = [kp.co.x for fc in curves(dup) for kp in fc.keyframe_points]
    start, end = min(frames), max(frames)
    for fc in curves(dup):
        for kp in fc.keyframe_points:
            kp.co.x = start + end - kp.co.x
            kp.handle_left.x = start + end - kp.handle_left.x
            kp.handle_right.x = start + end - kp.handle_right.x
        fc.update()
    return dup


def stamp_credit(path, credit):
    data = bytearray(open(path, "rb").read())
    json_len = struct.unpack_from("<I", data, 12)[0]
    raw = bytes(data[20 : 20 + json_len]).rstrip(b" ")
    gltf = json.loads(raw)
    gltf.setdefault("asset", {})["copyright"] = credit
    gltf["asset"]["extras"] = {
        "author": "vinish.dev",
        "license": "CC BY 4.0",
        "source": "https://vinish.dev/free-3d-models/knights",
        "credit": credit,
    }
    encoded = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    pad = (4 - (len(encoded) % 4)) % 4
    encoded += b" " * pad
    bin_chunk = data[20 + json_len :]
    out = bytearray()
    total = 12 + 8 + len(encoded) + len(bin_chunk)
    out += struct.pack("<4sII", b"glTF", 2, total)
    out += struct.pack("<I4s", len(encoded), b"JSON")
    out += encoded
    out += bin_chunk
    open(path, "wb").write(out)


def retarget_model(model):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    bpy.ops.import_scene.gltf(filepath=SRC_ANIM)
    src = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    src.name = "KayKit"
    src_actions = {}
    for action in bpy.data.actions:
        src_actions.setdefault(action.name.split(".")[0], action)
    for obj in list(bpy.data.objects):
        if obj != src and obj.type == "MESH":
            obj.hide_set(True)
            obj.hide_render = True

    before = set(bpy.data.objects)
    before_actions = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=os.path.join(CLEAN, model + ".glb"))
    imported = [o for o in bpy.data.objects if o not in before]
    dst = next(o for o in imported if o.type == "ARMATURE")
    for obj in imported:
        if obj.type == "MESH" and obj.name == "Icosphere":
            bpy.data.objects.remove(obj, do_unlink=True)
    # KayKit already owns Idle. Keep the newly imported vinish clips aside.
    for action in list(bpy.data.actions):
        if action not in before_actions:
            action.name = action.name.split(".")[0] + "__keep"

    for pb in dst.pose.bones:
        pb.rotation_mode = "QUATERNION"

    src.data.pose_position = "REST"
    dst.data.pose_position = "REST"
    bpy.context.view_layer.update()
    src_rest = {name: rest_rot(src, name) for name in SOURCE_FOR.values() if name in src.pose.bones}
    dst_rest = {name: rest_rot(dst, name) for name in SOURCE_FOR if name in dst.pose.bones}
    src_hips_rest = world_loc(src, "hips")
    dst_hips_rest = world_loc(dst, "Hips")
    src_height = max(0.2, src_hips_rest.z)
    dst_height = max(0.2, dst_hips_rest.z)
    scale = dst_height / src_height
    src.data.pose_position = "POSE"
    dst.data.pose_position = "POSE"

    walk = bpy.data.actions.get("Walk__keep")
    run = bpy.data.actions.get("Run__keep")
    idle = bpy.data.actions.get("Idle__keep")
    if not walk or not run:
        raise RuntimeError(model + " is missing Walk/Run")
    copy_action(walk, "Walking_A")
    copy_action(run, "Running_A")
    # Walking_Backwards is retargeted below if the KayKit clip exists; otherwise reverse Walk.
    made = ["Idle", "Walk", "Run", "Walking_A", "Running_A"]

    for clip in CLIPS:
        action = src_actions.get(clip)
        if not action:
            if clip == "Walking_Backwards":
                reverse_action(walk, "Walking_Backwards")
                made.append(clip)
            elif clip == "Lie_Idle" and bpy.data.actions.get("Lie_Down__vinish"):
                copy_action(bpy.data.actions["Lie_Down__vinish"], "Lie_Idle__vinish")
                made.append(clip)
            else:
                print("missing clip", clip)
            continue
        start, end = frame_range(action)
        # KayKit already owns this action name. Bake under a temporary name,
        # then replace the source action so the export keeps the game clip name.
        baked = bpy.data.actions.new(clip + "__vinish")
        assign(dst, baked)
        assign(src, action)
        for frame in range(start, end + 1):
            bpy.context.scene.frame_set(frame)
            bpy.context.view_layer.update()
            for dst_name, src_name in SOURCE_FOR.items():
                if src_name not in src.pose.bones or dst_name not in dst.pose.bones:
                    continue
                delta = world_rot(src, src_name) @ src_rest[src_name].inverted()
                set_world_rot(dst, dst_name, delta @ dst_rest[dst_name])
                pb = dst.pose.bones[dst_name]
                pb.rotation_mode = "QUATERNION"
                pb.keyframe_insert("rotation_quaternion", frame=frame)
            # Keep the authored hip height bob, and add the source vertical drop.
            hips = dst.pose.bones["Hips"]
            src_delta = world_loc(src, "hips") - src_hips_rest
            hips.location = (0, src_delta.z * scale, 0)
            hips.keyframe_insert("location", frame=frame)
            if "Neck" in dst.pose.bones and "head" in src.pose.bones:
                neck = dst.pose.bones["Neck"]
                neck.rotation_mode = "QUATERNION"
                head_delta = world_rot(src, "head") @ src_rest["head"].inverted()
                neck_delta = Quaternion().slerp(head_delta, 0.35)
                set_world_rot(dst, "Neck", neck_delta @ rest_rot(dst, "Neck"))
                neck.keyframe_insert("rotation_quaternion", frame=frame)
            # Re-bind the slot after the first keyframe creates it.
            assign(dst, baked)
        made.append(clip)
        print(model, clip, start, end, "keys", len(curves(baked)))

    if "Walking_Backwards" not in made:
        reverse_action(walk, "Walking_Backwards")
        made.append("Walking_Backwards")

    for clip in CLIPS:
        baked = bpy.data.actions.get(clip + "__vinish")
        if not baked:
            continue
        drop_action(clip)
        baked.name = clip
    keep = {"Idle": idle, "Walk": walk, "Run": run}
    wanted = set(made) | {"Walking_A", "Running_A", "Walking_Backwards", "Idle", "Walk", "Run"}
    for name, action in keep.items():
        if action:
            drop_action(name)
            action.name = name
    for action in list(bpy.data.actions):
        if action.name not in wanted:
            bpy.data.actions.remove(action)

    bpy.ops.object.select_all(action="DESELECT")
    dst.select_set(True)
    for obj in bpy.data.objects:
        if obj.type == "MESH" and (obj.parent == dst or obj.find_armature() == dst):
            obj.select_set(True)
    bpy.context.view_layer.objects.active = dst
    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, model + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=dest,
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_nla_strips=False,
        export_skins=True,
        export_yup=True,
        export_apply=False,
    )
    stamp_credit(dest, CREDITS[model])
    idle_keys = len(curves(bpy.data.actions.get("Idle")))
    walk_keys = len(curves(bpy.data.actions.get("Walk")))
    if idle_keys < 20 or walk_keys < 20:
        raise RuntimeError(f"{model} lost locomotion keys: Idle {idle_keys}, Walk {walk_keys}")
    if "Lie_Idle" not in {a.name for a in bpy.data.actions}:
        raise RuntimeError(model + " is missing Lie_Idle")
    print("wrote", dest, os.path.getsize(dest), "clips", len(made), "idleCurves", idle_keys)
    void = Matrix, Vector


for model in MODELS:
    if ONLY and model != ONLY:
        continue
    retarget_model(model)
