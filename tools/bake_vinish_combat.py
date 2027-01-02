# Bake combat clips onto the vinish 17-bone knights.
# Source Idle/Walk/Run stay. Local -X swings a hanging arm forward; local -Z
# raises the right arm out and up. Hips +X leans the body forward.
import json
import math
import os
import struct
import sys

import bpy

CLEAN = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/vinish/clean"
OUT = sys.argv[sys.argv.index("--") + 2] if "--" in sys.argv else "/tmp/vinish/anim"

MODELS = [
    "plate-armour-knight",
    "black-knight",
    "great-helm-knight",
    "brigandine-knight",
    "chain-mail-knight",
]

CREDITS = {
    "plate-armour-knight": '"Plate Armour Knight" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0. Modified: hip sword removed, combat clips added.',
    "black-knight": '"Black Knight" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0. Modified: shield, straps and hip sword removed, combat clips added.',
    "great-helm-knight": '"Great Helm Knight" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0. Modified: shield, straps and hip sword removed, combat clips added.',
    "brigandine-knight": '"Brigandine Knight" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0. Modified: shield, straps and mace removed, combat clips added.',
    "chain-mail-knight": '"Chain Mail Knight" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0. Modified: shield, straps and hip sword removed, combat clips added.',
}


def curves(action):
    found = []
    if getattr(action, "is_action_layered", False) or hasattr(action, "layers"):
        for layer in action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    found.extend(list(bag.fcurves))
    elif hasattr(action, "fcurves"):
        found.extend(list(action.fcurves))
    return found


def assign(arm, action):
    arm.animation_data_create()
    arm.animation_data.action = action
    if hasattr(arm.animation_data, "action_slot") and getattr(action, "slots", None):
        try:
            arm.animation_data.action_slot = action.slots[0]
        except Exception:
            pass


def reset(arm):
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)


def key_pose(arm, action, frame, pose, hips_loc=None):
    assign(arm, action)
    reset(arm)
    for name, euler in pose.items():
        pb = arm.pose.bones.get(name)
        if not pb:
            continue
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = tuple(math.radians(a) for a in euler)
    if hips_loc and "Hips" in arm.pose.bones:
        arm.pose.bones["Hips"].location = hips_loc
    for pb in arm.pose.bones:
        pb.keyframe_insert("rotation_euler", frame=frame)
        pb.keyframe_insert("location", frame=frame)


def make_clip(arm, name, keys):
    action = bpy.data.actions.new(name)
    for frame, pose, *rest in keys:
        key_pose(arm, action, frame, pose, rest[0] if rest else None)
    for fc in curves(action):
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
    return action


def copy_action(src, name):
    dup = src.copy()
    dup.name = name
    return dup


def reverse_action(src, name):
    dup = src.copy()
    dup.name = name
    frames = []
    for fc in curves(dup):
        for kp in fc.keyframe_points:
            frames.append(kp.co.x)
    if not frames:
        return dup
    start, end = min(frames), max(frames)
    for fc in curves(dup):
        for kp in fc.keyframe_points:
            kp.co.x = start + end - kp.co.x
            kp.handle_left.x = start + end - kp.handle_left.x
            kp.handle_right.x = start + end - kp.handle_right.x
        fc.update()
    return dup


GUARD = {
    "UpperArm_R": (-48, 16, -8),
    "LowerArm_R": (-78, 6, 0),
    "UpperArm_L": (-42, -22, 10),
    "LowerArm_L": (-82, -4, 0),
    "Chest": (6, -4, 0),
    "Head": (-4, 0, 0),
}
READY = {
    "UpperArm_R": (-28, 10, -6),
    "LowerArm_R": (-42, 4, 0),
    "UpperArm_L": (-24, -12, 8),
    "LowerArm_L": (-40, -4, 0),
    "Chest": (3, 0, 0),
}


def bake(model):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    bpy.ops.import_scene.gltf(filepath=os.path.join(CLEAN, model + ".glb"))
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.name == "Icosphere":
            bpy.data.objects.remove(obj, do_unlink=True)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")

    walk = bpy.data.actions.get("Walk")
    run = bpy.data.actions.get("Run")
    if walk:
        copy_action(walk, "Walking_A")
        reverse_action(walk, "Walking_Backwards")
    if run:
        copy_action(run, "Running_A")
        copy_action(run, "Running_Strafe_Left")
        copy_action(run, "Running_Strafe_Right")

    make_clip(
        arm,
        "2H_Melee_Idle",
        [
            (1, GUARD),
            (16, {**GUARD, "Chest": (8, -4, 0), "UpperArm_R": (-52, 16, -8)}),
            (32, GUARD),
        ],
    )
    make_clip(arm, "Blocking", [(1, GUARD), (12, {**GUARD, "Chest": (8, -4, 0)}), (24, GUARD)])
    make_clip(arm, "Block", [(1, GUARD), (8, READY)])
    make_clip(
        arm,
        "Block_Hit",
        [
            (1, GUARD),
            (4, {**GUARD, "Chest": (-6, 8, 6), "UpperArm_L": (-50, -18, 12), "Head": (-8, 4, 0)}),
            (12, GUARD),
        ],
    )

    def attack(name, wind, strike, recover=22):
        make_clip(arm, name, [(1, READY), (6, wind), (12, strike), (recover, READY)])

    attack(
        "1H_Melee_Attack_Slice_Horizontal",
        {**GUARD, "UpperArm_R": (-35, -40, -35), "LowerArm_R": (-30, 0, 0), "Chest": (4, 16, 0), "Hips": (0, 10, 0)},
        {**GUARD, "UpperArm_R": (-75, 50, -6), "LowerArm_R": (-16, 0, 0), "Chest": (8, -18, 0), "Hips": (0, -12, 0)},
    )
    attack(
        "1H_Melee_Attack_Slice_Diagonal",
        {**GUARD, "UpperArm_R": (-120, -16, -28), "LowerArm_R": (-36, 0, 0), "Chest": (-6, 12, 0)},
        {**GUARD, "UpperArm_R": (-58, 36, -4), "LowerArm_R": (-14, 0, 0), "Chest": (14, -14, 0)},
    )
    attack(
        "1H_Melee_Attack_Chop",
        {**GUARD, "UpperArm_R": (-150, -8, -18), "LowerArm_R": (-40, 0, 0), "Chest": (-10, 8, 0), "Head": (-6, 0, 0)},
        {**GUARD, "UpperArm_R": (-62, 8, -4), "LowerArm_R": (-18, 0, 0), "Chest": (18, -6, 0), "Head": (6, 0, 0)},
    )
    attack(
        "1H_Melee_Attack_Stab",
        {**GUARD, "UpperArm_R": (-36, 8, -6), "LowerArm_R": (-88, 0, 0), "Chest": (2, 6, 0)},
        {**GUARD, "UpperArm_R": (-82, 4, -2), "LowerArm_R": (-6, 0, 0), "Chest": (12, -4, 0)},
    )
    attack(
        "2H_Melee_Attack_Slice",
        {**GUARD, "UpperArm_R": (-40, -36, -28), "UpperArm_L": (-40, 36, 28), "LowerArm_R": (-36, 0, 0), "LowerArm_L": (-36, 0, 0), "Chest": (4, 16, 0)},
        {**GUARD, "UpperArm_R": (-78, 42, -4), "UpperArm_L": (-70, -20, 8), "LowerArm_R": (-18, 0, 0), "LowerArm_L": (-28, 0, 0), "Chest": (8, -16, 0)},
    )
    attack(
        "2H_Melee_Attack_Chop",
        {**GUARD, "UpperArm_R": (-148, 0, -12), "UpperArm_L": (-140, 0, 12), "LowerArm_R": (-42, 0, 0), "LowerArm_L": (-42, 0, 0), "Chest": (-12, 0, 0)},
        {**GUARD, "UpperArm_R": (-64, 0, -4), "UpperArm_L": (-58, 0, 6), "LowerArm_R": (-16, 0, 0), "LowerArm_L": (-20, 0, 0), "Chest": (20, 0, 0)},
    )
    attack(
        "2H_Melee_Attack_Stab",
        {**GUARD, "UpperArm_R": (-34, 0, -8), "UpperArm_L": (-34, 0, 8), "LowerArm_R": (-80, 0, 0), "LowerArm_L": (-80, 0, 0)},
        {**GUARD, "UpperArm_R": (-84, 0, -2), "UpperArm_L": (-78, 0, 4), "LowerArm_R": (-8, 0, 0), "LowerArm_L": (-10, 0, 0), "Chest": (12, 0, 0)},
    )
    attack(
        "2H_Melee_Attack_Spin",
        {**GUARD, "UpperArm_R": (-50, -24, -16), "UpperArm_L": (-46, 20, 14), "Chest": (4, 18, 0), "Hips": (0, 16, 0)},
        {**GUARD, "UpperArm_R": (-76, 30, -4), "UpperArm_L": (-60, -16, 8), "Chest": (8, -20, 0), "Hips": (0, -18, 0)},
        26,
    )
    attack(
        "2H_Melee_Attack_Spinning",
        {**GUARD, "Hips": (0, 28, 0), "Chest": (4, 16, 0), "UpperArm_R": (-70, -10, -8)},
        {**GUARD, "Hips": (0, -32, 0), "Chest": (8, -18, 0), "UpperArm_R": (-80, 24, -4)},
        28,
    )

    step = {
        "UpperArm_R": (-30, 10, -6),
        "LowerArm_R": (-40, 0, 0),
        "UpperArm_L": (-26, -10, 6),
        "LowerArm_L": (-36, 0, 0),
        "Chest": (12, 0, 0),
    }
    make_clip(arm, "Dodge_Forward", [(1, READY), (6, {**step, "UpperLeg_L": (-36, 0, 0), "LowerLeg_L": (28, 0, 0), "UpperLeg_R": (16, 0, 0), "Hips": (10, 0, 0)}), (14, READY)])
    make_clip(arm, "Dodge_Backward", [(1, READY), (6, {**step, "UpperLeg_R": (-28, 0, 0), "LowerLeg_R": (22, 0, 0), "Chest": (-8, 0, 0), "Hips": (-8, 0, 0)}), (14, READY)])
    make_clip(arm, "Dodge_Left", [(1, READY), (6, {**step, "UpperLeg_L": (-20, 0, 18), "LowerLeg_L": (16, 0, 0), "Hips": (4, 0, 8), "Chest": (8, 0, 6)}), (14, READY)])
    make_clip(arm, "Dodge_Right", [(1, READY), (6, {**step, "UpperLeg_R": (-20, 0, -18), "LowerLeg_R": (16, 0, 0), "Hips": (4, 0, -8), "Chest": (8, 0, -6)}), (14, READY)])
    make_clip(arm, "Hit_A", [(1, READY), (5, {"Chest": (-16, 8, 6), "Head": (-10, 6, 0), "UpperArm_R": (8, 0, -12), "UpperArm_L": (6, 0, 10), "Hips": (-6, 4, 0)}), (14, READY)])
    make_clip(arm, "Hit_B", [(1, READY), (5, {"Chest": (-14, -8, -8), "Head": (-8, -6, 0), "UpperArm_R": (6, 0, -10), "UpperArm_L": (8, 0, 12), "Hips": (-4, -4, 0)}), (16, READY)])

    fallen = {"Hips": (-88, 0, 6), "Chest": (-8, 0, 0), "UpperArm_R": (10, 0, -24), "UpperArm_L": (8, 0, 22), "Head": (-6, 0, 0)}
    # Hips location is local to a bone that points up, so Y drops the body.
    down = (0, -0.72, 0.02)
    make_clip(arm, "Lie_Down", [(1, READY), (10, {"Hips": (-50, 0, 0), "Chest": (-10, 0, 0), "UpperLeg_R": (-20, 0, 0)}, (0, -0.28, 0)), (18, fallen, down)])
    make_clip(arm, "Lie_StandUp", [(1, fallen, down), (12, {"Hips": (-28, 0, 0), "Chest": (8, 0, 0), "UpperLeg_R": (-36, 0, 0)}, (0, -0.18, 0)), (22, READY)])
    make_clip(arm, "Lie_Idle", [(1, fallen, down), (16, fallen, down)])
    make_clip(
        arm,
        "Death_A",
        [
            (1, READY),
            (8, {"Chest": (-12, 0, 6), "Head": (-10, 0, 0), "Hips": (-16, 0, 0)}),
            (20, fallen, down),
        ],
    )
    make_clip(
        arm,
        "Cheer",
        [
            (1, READY),
            (10, {"UpperArm_R": (-150, 0, -12), "UpperArm_L": (-145, 0, 12), "Chest": (-4, 0, 0)}),
            (20, {"UpperArm_R": (-130, 0, -8), "UpperArm_L": (-155, 0, 10)}),
            (30, {"UpperArm_R": (-150, 0, -12), "UpperArm_L": (-145, 0, 12)}),
        ],
    )
    make_clip(arm, "Use_Item", [(1, READY), (8, {"UpperArm_L": (-70, -8, 12), "LowerArm_L": (-50, 0, 0), "Head": (10, 0, 0)}), (18, READY)])

    bpy.ops.object.mode_set(mode="OBJECT")
    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, model + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=dest,
        export_format="GLB",
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_skins=True,
        export_yup=True,
    )
    stamp_credit(dest, CREDITS[model])
    print("baked", model, os.path.getsize(dest))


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


for model in MODELS:
    bake(model)
