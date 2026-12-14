"""Run via Blender on the generated studio scene. Check every pose in metres."""
import bpy
import json
from pathlib import Path
from mathutils import Matrix, Vector, Quaternion

data = json.loads(Path(bpy.path.abspath('//rig.json')).read_text())
scene = bpy.context.scene
objects = bpy.data.objects
bones = {i:n for i,n in enumerate(data['nodes']) if n.get('bone')}
assert len(bones) == len(objects['Samurai FK'].data.bones) == 52
assert scene.frame_end == data['frames']
base = objects['Samurai Eclipse'].matrix_world.copy()
worst = 0
for frame in range(1,scene.frame_end+1):
    scene.frame_set(frame)
    world = {}
    for i, n in bones.items():
        key = n['keys'][0 if len(n['keys']) == 1 else frame-1]
        local = Matrix.LocRotScale(Vector(key[:3]), Quaternion((key[6],*key[3:6])),Vector(key[7:10]))
        expected = world.get(n.get('parent'),base) @ local
        world[i] = expected
        actual = objects[n['name']].matrix_world
        for offset in (Vector(), Vector((0,100,0)),Vector((0,0,100))):
            gap = (actual @ offset - expected @ offset).length
            worst = max(worst,gap)
            assert gap < 0.00005, (frame,n['name'],gap)
    face=objects['face'].data.shape_keys.key_blocks
    assert all(0<=face[k].value<=1 for k in ('Blink','Focus','Exhale'))
print(f'{len(bones)} bones, {scene.frame_end} frames. Maximum deviation {worst*1000:.5f} mm')
