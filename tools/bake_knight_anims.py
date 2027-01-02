# Bake 8-direction locomotion and combat clips onto the CC0 Quaternius knight.
# Blender 5 layered actions: fcurves live on channelbags, not Action.fcurves.
import math
import bpy
from mathutils import Euler, Quaternion, Vector

SRC = "/agent/repos/fursan-arena/assets/knights/knight.glb"
OUT = "/agent/repos/fursan-arena/assets/knights/knight.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
arm.animation_data_create()
scene = bpy.context.scene
scene.render.fps = 24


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


def assign(action):
    arm.animation_data.action = action
    if hasattr(arm.animation_data, "action_slot") and getattr(action, "slots", None):
        try:
            arm.animation_data.action_slot = action.slots[0]
        except Exception:
            pass


def snapshot():
    return {b.name: (b.rotation_quaternion.copy(), b.location.copy(), b.scale.copy()) for b in arm.pose.bones}


def apply_snap(snap):
    for bone in arm.pose.bones:
        q, loc, sc = snap[bone.name]
        bone.rotation_mode = "QUATERNION"
        bone.rotation_quaternion = q.copy()
        bone.location = loc.copy()
        bone.scale = sc.copy()


def add_euler(name, xyz):
    bone = arm.pose.bones[name]
    bone.rotation_mode = "QUATERNION"
    eul = bone.rotation_quaternion.to_euler("XYZ")
    eul.x += xyz[0]
    eul.y += xyz[1]
    eul.z += xyz[2]
    bone.rotation_quaternion = eul.to_quaternion()


def key_all(frame):
    for bone in arm.pose.bones:
        bone.keyframe_insert("rotation_quaternion", frame=frame)
        bone.keyframe_insert("location", frame=frame)


def new_action(name):
    if name in bpy.data.actions:
        bpy.data.actions.remove(bpy.data.actions[name])
    action = bpy.data.actions.new(name)
    assign(action)
    return action


def copy_action(src_name, dst_name):
    src = bpy.data.actions[src_name]
    dst = src.copy()
    dst.name = dst_name
    return dst


def reverse_action(action):
    start, end = action.frame_range
    for fc in curves(action):
        for kp in fc.keyframe_points:
            kp.co.x = start + end - kp.co.x
            kp.handle_left.x = start + end - kp.handle_left.x
            kp.handle_right.x = start + end - kp.handle_right.x
        fc.update()


def rotate_locomotion(action, yaw, reverse=False):
    if reverse:
        reverse_action(action)
    assign(action)
    start, end = int(action.frame_range[0]), int(action.frame_range[1])
    # Large hip yaws fold this rig over. Keep the lean small and step the feet sideways.
    lean = max(-0.22, min(0.22, yaw * 0.16))
    side = math.sin(yaw)
    rot = Euler((0.0, 0.0, lean), "XYZ").to_quaternion()
    span = max(1, end - start)
    for frame in range(start, end + 1):
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        hips = arm.pose.bones["Hips"]
        torso = arm.pose.bones["Torso"]
        hips.rotation_mode = "QUATERNION"
        torso.rotation_mode = "QUATERNION"
        if abs(lean) > 0.01:
            hips.rotation_quaternion = rot @ hips.rotation_quaternion
            torso.rotation_quaternion = rot.inverted() @ torso.rotation_quaternion
            hips.keyframe_insert("rotation_quaternion", frame=frame)
            torso.keyframe_insert("rotation_quaternion", frame=frame)
        phase = (frame - start) / span
        swing = math.sin(phase * math.pi * 2.0) * 0.0025 * side
        for name, sign in (("Foot.L", 1.0), ("Foot.R", -1.0), ("PoleTarget.L", 1.0), ("PoleTarget.R", -1.0)):
            bone = arm.pose.bones[name]
            bone.location.x += swing * sign + 0.0015 * side
            bone.keyframe_insert("location", frame=frame)


def bake_from_idle(name, frames, poser):
    idle = bpy.data.actions["HumanArmature|Idle_swordRight"]
    assign(idle)
    scene.frame_set(8)
    bpy.context.view_layer.update()
    base = snapshot()
    action = new_action(name)
    last = frames[-1][0]
    for frame, edits in frames:
        apply_snap(base)
        poser(edits)
        key_all(frame)
    action.use_frame_range = True
    action.frame_start = frames[0][0]
    action.frame_end = last
    return action


def pose_edit(edits):
    for bone, xyz in edits.items():
        add_euler(bone, xyz)


# --- locomotion -----------------------------------------------------------
walk = "HumanArmature|Walking"
run = "HumanArmature|Run_swordRight"
dirs = {
    "F": 0.0,
    "FR": -math.pi / 4,
    "R": -math.pi / 2,
    "BR": -3 * math.pi / 4,
    "B": math.pi,
    "BL": 3 * math.pi / 4,
    "L": math.pi / 2,
    "FL": math.pi / 4,
}
for tag, yaw in dirs.items():
    reverse = tag in ("B", "BR", "BL")
    walk_yaw = 0.0 if tag in ("F", "B") else yaw
    if tag == "F":
        copy_action(walk, f"HumanArmature|Walk_{tag}")
        copy_action(run, f"HumanArmature|Run_{tag}")
        continue
    w = copy_action(walk, f"HumanArmature|Walk_{tag}")
    rotate_locomotion(w, walk_yaw, reverse=reverse)
    r = copy_action(run, f"HumanArmature|Run_{tag}")
    rotate_locomotion(r, walk_yaw, reverse=reverse)

# Turn in place: walk cycle with a yaw sweep on the hips.
for tag, sign in (("L", 1.0), ("R", -1.0)):
    turn = copy_action(walk, f"HumanArmature|Turn_{tag}")
    assign(turn)
    start, end = int(turn.frame_range[0]), int(turn.frame_range[1])
    for frame in range(start, end + 1):
        scene.frame_set(frame)
        t = (frame - start) / max(1, end - start)
        yaw = sign * t * math.pi * 0.5
        hips = arm.pose.bones["Hips"]
        hips.rotation_mode = "QUATERNION"
        hips.rotation_quaternion = Euler((0.0, 0.0, yaw), "XYZ").to_quaternion() @ hips.rotation_quaternion
        hips.keyframe_insert("rotation_quaternion", frame=frame)

# Guard is a held combat idle with the sword ready.
bake_from_idle(
    "HumanArmature|Guard",
    [
        (0, {"UpperArm.R": (0.15, 0.35, 0.1), "LowerArm.R": (0.2, 0.0, 0.25), "UpperArm.L": (0.1, -0.2, -0.15), "Torso": (0.05, 0.0, -0.08)}),
        (20, {"UpperArm.R": (0.18, 0.38, 0.12), "LowerArm.R": (0.22, 0.0, 0.28), "UpperArm.L": (0.12, -0.22, -0.16), "Torso": (0.06, 0.0, -0.1)}),
        (40, {"UpperArm.R": (0.15, 0.35, 0.1), "LowerArm.R": (0.2, 0.0, 0.25), "UpperArm.L": (0.1, -0.2, -0.15), "Torso": (0.05, 0.0, -0.08)}),
    ],
    pose_edit,
)

# Attacks: wind / strike / recover. Times are authored at 24 fps.
attacks = {
    "Attack_Right": [
        (0, {"UpperArm.R": (0.2, 0.1, -0.7), "LowerArm.R": (0.1, 0.0, -0.3), "Torso": (0.0, 0.0, -0.35), "Hips": (0.0, 0.0, -0.15)}),
        (8, {"UpperArm.R": (0.1, 0.4, 0.9), "LowerArm.R": (0.3, 0.0, 0.4), "Torso": (0.08, 0.0, 0.4), "Hips": (0.0, 0.0, 0.2)}),
        (14, {"UpperArm.R": (0.15, 0.2, 0.35), "LowerArm.R": (0.15, 0.0, 0.2), "Torso": (0.04, 0.0, 0.15)}),
        (20, {}),
    ],
    "Attack_Left": [
        (0, {"UpperArm.R": (0.1, 0.5, 0.8), "LowerArm.R": (0.2, 0.0, 0.4), "Torso": (0.0, 0.0, 0.4), "Hips": (0.0, 0.0, 0.18)}),
        (8, {"UpperArm.R": (0.25, 0.15, -0.85), "LowerArm.R": (0.15, 0.0, -0.35), "Torso": (0.08, 0.0, -0.42), "Hips": (0.0, 0.0, -0.2)}),
        (14, {"UpperArm.R": (0.15, 0.25, -0.3), "Torso": (0.04, 0.0, -0.12)}),
        (20, {}),
    ],
    "Attack_Overhead": [
        (0, {"UpperArm.R": (-0.2, 1.15, 0.1), "LowerArm.R": (-0.3, 0.0, 0.1), "Torso": (-0.25, 0.0, 0.0), "UpperArm.L": (-0.2, 0.4, 0.0)}),
        (8, {"UpperArm.R": (0.55, 0.15, 0.2), "LowerArm.R": (0.45, 0.0, 0.1), "Torso": (0.35, 0.0, 0.05), "Hips": (0.12, 0.0, 0.0)}),
        (14, {"UpperArm.R": (0.25, 0.2, 0.1), "Torso": (0.12, 0.0, 0.0)}),
        (20, {}),
    ],
    "Attack_Thrust": [
        (0, {"UpperArm.R": (0.1, -0.35, -0.45), "LowerArm.R": (-0.4, 0.0, 0.0), "Torso": (0.0, 0.0, -0.2), "Hips": (0.0, 0.0, -0.08)}),
        (8, {"UpperArm.R": (0.35, 0.55, 0.15), "LowerArm.R": (0.55, 0.0, 0.05), "Torso": (0.12, 0.0, 0.18), "Hips": (0.08, 0.0, 0.1)}),
        (14, {"UpperArm.R": (0.2, 0.25, 0.05), "LowerArm.R": (0.2, 0.0, 0.0), "Torso": (0.05, 0.0, 0.06)}),
        (20, {}),
    ],
}
for name, frames in attacks.items():
    bake_from_idle("HumanArmature|" + name, frames, pose_edit)
    # Two-hand / pole variants reuse the same path with a heavier torso.
    heavy = []
    for frame, edits in frames:
        extra = dict(edits)
        extra["UpperArm.L"] = extra.get("UpperArm.L", (0.0, 0.0, 0.0))
        extra["Torso"] = tuple(a + b for a, b in zip(extra.get("Torso", (0, 0, 0)), (0.06, 0.0, 0.0)))
        heavy.append((frame, extra))
    bake_from_idle("HumanArmature|" + name + "_2H", heavy, pose_edit)

bake_from_idle(
    "HumanArmature|Attack_Spear",
    [
        (0, {"UpperArm.R": (0.05, -0.5, -0.2), "LowerArm.R": (-0.5, 0.0, 0.0), "UpperArm.L": (0.1, -0.3, 0.2), "Torso": (0.0, 0.0, -0.12)}),
        (8, {"UpperArm.R": (0.4, 0.7, 0.05), "LowerArm.R": (0.7, 0.0, 0.0), "UpperArm.L": (0.2, 0.2, 0.1), "Torso": (0.1, 0.0, 0.1), "Hips": (0.1, 0.0, 0.05)}),
        (16, {}),
    ],
    pose_edit,
)

bake_from_idle(
    "HumanArmature|Parry",
    [
        (0, {"UpperArm.L": (0.2, -0.5, -0.4), "LowerArm.L": (0.4, 0.0, -0.2), "UpperArm.R": (0.2, 0.45, 0.3), "Torso": (0.05, 0.0, 0.1)}),
        (10, {"UpperArm.L": (0.25, -0.55, -0.45), "LowerArm.L": (0.45, 0.0, -0.22), "UpperArm.R": (0.22, 0.5, 0.32), "Torso": (0.06, 0.0, 0.12)}),
        (20, {"UpperArm.L": (0.2, -0.5, -0.4), "LowerArm.L": (0.4, 0.0, -0.2), "UpperArm.R": (0.2, 0.45, 0.3)}),
    ],
    pose_edit,
)
bake_from_idle(
    "HumanArmature|PerfectParry",
    [
        (0, {"UpperArm.L": (0.1, -0.3, -0.2), "UpperArm.R": (0.15, 0.3, 0.2)}),
        (4, {"UpperArm.L": (0.45, -0.8, -0.6), "LowerArm.L": (0.6, 0.0, -0.3), "UpperArm.R": (0.4, 0.7, 0.45), "Torso": (-0.1, 0.0, 0.2)}),
        (10, {"UpperArm.L": (0.2, -0.5, -0.4), "UpperArm.R": (0.2, 0.45, 0.3)}),
    ],
    pose_edit,
)
bake_from_idle(
    "HumanArmature|Hit",
    [
        (0, {}),
        (4, {"Torso": (-0.35, 0.0, 0.15), "Head": (-0.2, 0.0, 0.1), "UpperArm.R": (-0.2, -0.2, 0.2), "Hips": (-0.1, 0.0, 0.05)}),
        (10, {"Torso": (-0.1, 0.0, 0.05)}),
        (14, {}),
    ],
    pose_edit,
)
bake_from_idle(
    "HumanArmature|HitSide",
    [
        (0, {}),
        (4, {"Torso": (0.05, 0.0, 0.45), "Head": (0.0, 0.0, 0.25), "Hips": (0.0, 0.0, 0.15), "UpperArm.R": (0.1, 0.0, 0.3)}),
        (12, {}),
    ],
    pose_edit,
)
bake_from_idle(
    "HumanArmature|HitOver",
    [
        (0, {}),
        (4, {"Torso": (0.45, 0.0, 0.0), "Head": (0.3, 0.0, 0.0), "Hips": (0.15, 0.0, 0.0), "UpperArm.R": (0.3, 0.0, 0.0)}),
        (12, {}),
    ],
    pose_edit,
)
bake_from_idle(
    "HumanArmature|HitThrust",
    [
        (0, {}),
        (4, {"Torso": (-0.4, 0.0, -0.1), "Hips": (-0.12, 0.0, 0.0), "UpperArm.R": (-0.25, -0.15, 0.0)}),
        (12, {}),
    ],
    pose_edit,
)
bake_from_idle(
    "HumanArmature|Stagger",
    [
        (0, {}),
        (6, {"Torso": (-0.2, 0.15, 0.35), "Hips": (-0.08, 0.1, 0.2), "Head": (-0.15, 0.1, 0.2), "UpperArm.R": (-0.3, -0.2, 0.4), "UpperLeg.L": (0.2, 0.0, 0.1)}),
        (14, {"Torso": (-0.1, 0.05, 0.15), "Hips": (0.0, 0.0, 0.08)}),
        (22, {}),
    ],
    pose_edit,
)
bake_from_idle(
    "HumanArmature|Knockdown",
    [
        (0, {}),
        (8, {"Hips": (-0.8, 0.0, 0.2), "Torso": (-0.4, 0.0, 0.1), "UpperLeg.L": (0.6, 0.0, 0.0), "UpperLeg.R": (0.4, 0.0, 0.0)}),
        (16, {"Hips": (-1.4, 0.0, 0.3), "Torso": (-0.3, 0.0, 0.2), "Head": (-0.2, 0.0, 0.0)}),
    ],
    pose_edit,
)
bake_from_idle(
    "HumanArmature|GetUp",
    [
        (0, {"Hips": (-1.4, 0.0, 0.3), "Torso": (-0.3, 0.0, 0.2)}),
        (10, {"Hips": (-0.6, 0.0, 0.1), "Torso": (-0.2, 0.0, 0.0), "UpperLeg.L": (0.5, 0.0, 0.0)}),
        (18, {}),
    ],
    pose_edit,
)
bake_from_idle(
    "HumanArmature|Victory",
    [
        (0, {}),
        (10, {"UpperArm.R": (-0.3, 1.2, 0.2), "LowerArm.R": (-0.2, 0.0, 0.1), "Torso": (-0.1, 0.0, 0.0), "Head": (-0.15, 0.0, 0.0)}),
        (24, {"UpperArm.R": (-0.25, 1.15, 0.15), "LowerArm.R": (-0.15, 0.0, 0.1), "Torso": (-0.08, 0.0, 0.05)}),
        (36, {"UpperArm.R": (-0.3, 1.2, 0.2), "Torso": (-0.1, 0.0, 0.0)}),
    ],
    pose_edit,
)
bake_from_idle(
    "HumanArmature|Heal",
    [
        (0, {}),
        (12, {"UpperArm.L": (0.4, -0.3, -0.5), "LowerArm.L": (0.6, 0.0, 0.0), "Head": (0.2, 0.0, 0.0), "Torso": (0.1, 0.0, 0.0)}),
        (24, {"UpperArm.L": (0.35, -0.25, -0.45), "Head": (0.15, 0.0, 0.0)}),
        (36, {}),
    ],
    pose_edit,
)

# Drop helper meshes the importer sometimes leaves behind.
for obj in list(bpy.data.objects):
    if obj.name.startswith("Icosphere"):
        bpy.data.objects.remove(obj, do_unlink=True)

assign(bpy.data.actions["HumanArmature|Idle_swordRight"])

# Push every action onto its own NLA track so the exporter writes the full set.
arm.animation_data.action = None
while arm.animation_data.nla_tracks:
    arm.animation_data.nla_tracks.remove(arm.animation_data.nla_tracks[0])
for action in bpy.data.actions:
    track = arm.animation_data.nla_tracks.new()
    track.name = action.name
    start = int(action.frame_range[0])
    track.strips.new(action.name, start, action)

bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_animations=True,
    export_skins=True,
    export_nla_strips=True,
    export_force_sampling=True,
)
print("exported", OUT)
print("actions", sorted(a.name for a in bpy.data.actions))
