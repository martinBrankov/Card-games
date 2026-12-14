"""Convert the local joint tracks into editable Blender FK pose channels."""
import bpy
from mathutils import Matrix, Vector, Quaternion


def make_skeleton(base, nodes, objects):
    tracks = {i: n for i, n in enumerate(nodes) if n.get('bone')}
    armature = bpy.data.armatures.new('Samurai anatomy')
    rig = bpy.data.objects.new('Samurai FK', armature)
    bpy.context.scene.collection.objects.link(rig)
    rig.parent = base
    rig.show_in_front = True
    armature.display_type = 'STICK'
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    joints = {}
    offsets = {}
    for i, n in tracks.items():
        name = n['name']
        parent = joints.get(n.get('parent'))
        offsets[i] = Vector(n['keys'][0][:3])
        bone = armature.edit_bones.new(name)
        bone.parent = parent
        bone.head = offsets[i] + (parent.head if parent else Vector())
        # Rest in a neutral stance. Tail direction sets the editable local axes.
        children = [v for v in tracks.values() if v.get('parent') == i]
        if name == 'root':
            delta = (0, 130, 0)
        elif name == 'body':
            delta = (0, 519, 0)
        elif name == 'head':
            delta = (0, 340, 0)
        elif name.startswith('ankle'):
            delta = (0, -70, 258)
        elif name.startswith('wrist'):
            delta = (0, -132, 0)
        elif children:
            delta = children[0]['keys'][0][:3]
        else:
            delta = (0, -33, 0)
        bone.tail = bone.head + Vector(delta)
        joints[i] = bone
    bpy.ops.object.mode_set(mode='OBJECT')
    for i, n in tracks.items():
        pose = rig.pose.bones[n['name']]
        pose.rotation_mode = 'QUATERNION'
        basis = pose.bone.matrix_local.to_quaternion()
        inv = basis.inverted()
        obj = objects[i]
        # Blender attaches children to bone tails. Restore the original joint
        # origin and axes so accessories keep their authored local coordinates.
        obj.parent = rig
        obj.parent_type = 'BONE'
        obj.parent_bone = pose.name
        obj.matrix_parent_inverse = Matrix.Translation((0,-pose.bone.length,0)) @ inv.to_matrix().to_4x4()
        obj.matrix_basis = Matrix.Identity(4)
        previous = None
        for frame, key in enumerate(n['keys'],1):
            pose.location = inv @ (Vector(key[:3]) - offsets[i])
            q = inv @ Quaternion((key[6],*key[3:6])) @ basis
            if previous is not None and previous.dot(q) < 0:
                q.negate()
            previous = q
            pose.rotation_quaternion = q
            pose.scale = key[7:10]
            if len(n['keys']) > 1:
                for prop in ['location','rotation_quaternion','scale']:
                    pose.keyframe_insert(data_path=prop, frame=frame, group=pose.name)
    rig.animation_data.action.name = 'Idle • Big Win • Free Spins'
    rig.select_set(False)
    return rig
