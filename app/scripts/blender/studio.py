"""Build an editable, packed Samurai Eclipse studio scene and the browser hair asset."""
import bpy
import json
import math
import random
from pathlib import Path
from mathutils import Vector
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from skeleton import make_skeleton

APP = Path(__file__).resolve().parents[2]
OUT = APP / '.blender'
ART = APP / 'public/asset-packs/gold/games/samurai'
data = json.loads((OUT/'rig.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_end = data['frames']
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 8
scene.cycles.use_denoising = True
scene.render.resolution_x = 480
scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Warm studio')
scene.world.color = (.19,.16,.15)
scene.view_settings.view_transform = 'AgX'
for clip in data['clips']:
    scene.timeline_markers.new(clip['name'],frame=clip['frame'])

def material(name,color,rough=.6,metal=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    m.diffuse_color=(*color,1)
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=m.diffuse_color
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Metallic'].default_value=metal
    return m

def texture(m,name,layer):
    tree=m.node_tree
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str(ART/(name+'.webp')),check_existing=True)
    tex.location=(-580,0 if layer=='UV' else -370)
    uv=tree.nodes.new('ShaderNodeUVMap')
    uv.uv_map=layer
    uv.location=(tex.location.x-220,tex.location.y)
    tree.links.new(uv.outputs[0],tex.inputs[0])
    return tex.outputs[0]

def surface(d):
    m=material(d.get('map','Trim'),d['color'],d['rough'],d['metal'])
    if not d.get('map'): return m
    tree=m.node_tree
    color=texture(m,d['map'],'UV')
    if d['map']=='face':
        mix=tree.nodes.new('ShaderNodeMixRGB')
        mix.location=(-120,120)
        attr=tree.nodes.new('ShaderNodeAttribute')
        attr.attribute_name='Side'
        attr.location=(-420,250)
        tree.links.new(attr.outputs['Fac'],mix.inputs[0])
        tree.links.new(color,mix.inputs[1])
        tree.links.new(texture(m,'profile','Profile'),mix.inputs[2])
        color=mix.outputs[0]
    bs=tree.nodes.get('Principled BSDF')
    bs.location=(150,0)
    tree.links.new(color,bs.inputs['Base Color'])
    return m

def triples(values):
    return list(zip(values[::3],values[1::3],values[2::3]))

def add(name,mesh=None):
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    return obj

def set_uv(mesh,layer,values):
    uv=mesh.uv_layers.new(name=layer)
    uv.data.foreach_set('uv',[x for loop in mesh.loops for x in values[loop.vertex_index]])

materials=[surface(m) for m in data['materials']]
base=add('Samurai Eclipse')
base.scale=(1/1600,)*3
base.rotation_euler.x=math.pi/2
objects=[]
for n in data['nodes']:
    mesh=None
    if 'vertices' in n:
        mesh=bpy.data.meshes.new(n['name'])
        mesh.from_pydata(triples(n['vertices']),[],triples(n['indices']))
        mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
        mat=data['materials'][n['material']]
        mesh.materials.append(materials[n['material']])
        if mat.get('map'):
            u=n['uv']
            set_uv(mesh,'UV',[(x*mat['repeat'][0]+mat['offset'][0],y*mat['repeat'][1]+mat['offset'][1]) for x,y in zip(u[::2],u[1::2])])
        if 'profile' in n:
            profile=triples(n['profile'])
            skull=triples(n['vertices'])
            for j,(x,y,z) in enumerate(skull):
                if y>350 or (z<-72 and y>124):
                    profile[j]=((492+x*1.48)/1254,1-(265+(y-300)*.46+z*.49)/1254,1)
            set_uv(mesh,'Profile',[(x,y) for x,y,_ in profile])
            mesh.attributes.new('Side','FLOAT','POINT').data.foreach_set('value',[v for _,_,v in profile])
    obj=add(n['name'],mesh)
    objects.append(obj)
    obj.parent=objects[n['parent']] if 'parent' in n else base
    obj.rotation_mode='QUATERNION'
    obj.empty_display_size=25
    if n.get('bone'):
        continue
    morphs=[]
    if n.get('morphs'):
        obj.shape_key_add(name='Basis')
        for shape in n['morphs']:
            morph=obj.shape_key_add(name=shape['name'])
            morph.data.foreach_set('co',shape['points'])
            morphs.append(morph)
    keys=n['keys']
    for frame,key in enumerate(keys,1):
        obj.location=key[:3]
        obj.rotation_quaternion=(key[6],*key[3:6])
        obj.scale=key[7:10]
        if len(keys)>1:
            for prop in ['location','rotation_quaternion','scale']:
                obj.keyframe_insert(data_path=prop,frame=frame)
        for morph,value in zip(morphs,key[10:]):
            morph.value=value
            morph.keyframe_insert(data_path='value',frame=frame)

armature=make_skeleton(base,data['nodes'],objects)
# Sweep tapering bundles along the actual scalp. Keep materials batched on mobile.
rng=random.Random(437)
verts,faces,slots=[],[],[]
def strand(path,radii,slot,sides=5):
    axis=Vector((1,0,0))
    for i,p in enumerate(path):
        tangent=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        if abs(axis.dot(tangent))>.97: axis=Vector((0,1,0))
        v=tangent.cross(axis).normalized()
        axis=v.cross(tangent).normalized()
        start=len(verts)
        for k in range(sides):
            a=math.tau*k/sides
            verts.append(p+radii[i]*(axis*math.cos(a)+v*math.sin(a)))
            if i:
                j=(k+1)%sides
                faces.append((start+k-sides,start+j-sides,start+j,start+k))
                slots.append(slot)

cols=209
def scalp(row,column):
    i,j=int(row),int(column)
    def ring(r):
        return Vector(skull[r*cols+j]).lerp(Vector(skull[r*cols+j+1]),column-j)
    return ring(i).lerp(ring(i+1),row-i)

for i in range(158):
    angle=i*math.tau/158
    front=math.cos(angle)
    start=round(26+4*rng.random()+max(0,-front)*79+24*math.sin(angle)**2-5*math.sin(2*angle)**2)
    path=[]
    for step in range(17):
        f=step/16
        row=start*(1-f)+12*f
        j=(.5+angle/math.tau+0.056*f+0.015*math.sin(f*math.pi)*math.sin(6*angle))%1*(cols-1)
        p=scalp(row,j)
        p+=Vector((p.x,p.y-245,p.z)).normalized()*(-1.6+7*f+rng.uniform(-.22,.22))
        path.append(p)
    path.extend([Vector((path[-1].x*.58,441,-47)),Vector((path[-1].x*.31,430,-104))])
    strand(path,[.3,1.3,2.4]+[rng.uniform(2.4,4.2)]*15+[1],rng.choices([0,1,2],[60,31,9])[0])
# Finer swept flyaways break up the outline of the larger locks.
for i in range(74):
    angle=rng.uniform(-math.pi,math.pi)
    hairline=28+rng.uniform(-2,4)+max(0,-math.cos(angle))*73+19*math.sin(angle)**2
    path=[]
    drift=rng.uniform(-.02,.04)
    arch=rng.uniform(3,12)
    for k in range(15):
        f=k/14
        col=(.5+angle/math.tau+drift*f)%1*(cols-1)
        p=scalp(hairline*(1-f)+10*f,col)
        path.append(p+Vector((p.x,p.y-245,p.z)).normalized()*(5+arch*math.sin(f*math.pi)))
    strand(path,[.22+.67*math.sin(math.pi*j/14) for j in range(15)],rng.choice([0,0,1]),4)
for i in range(64):
    a=math.tau*i/64
    path=[]
    for k in range(15):
        t=k/14
        r=21+27*math.sin(t*math.pi)+rng.uniform(-1,1)
        path.append(Vector((r*math.cos(a+t),421+38*t+r*math.sin(a+t),-78-122*t)))
    path.append(Vector((0,457,-206)))
    strand(path,[5]*15+[1],i%3 if i%7==0 else i%2,6)
for i in range(5):
    path=[Vector((34*math.cos(k*math.tau/32),429+34*math.sin(k*math.tau/32),-88-i*4)) for k in range(33)]
    strand(path,[3]*33,3 if i!=2 else 4,6)
for side in [-1,1]:
    for i in range(6):
        path=[Vector((side*(118+9*math.sin(t*math.pi)+i),304-152*t-i*6,48-18*t+i*2+9*math.sin(5*t))) for t in (k/14 for k in range(15))]
        strand(path,[1.5*(1-k/16) for k in range(15)],i%2)
hair=bpy.data.meshes.new('Swept locks')
hair.from_pydata(verts,[],faces)
for name,c in [('Ink',(.009,.006,.005)),('Ebony',(.019,.012,.008)),('Chestnut',(.036,.024,.016)),('Binding',(.125,.013,.008)),('Thread',(.34,.17,.044))]:
    hair.materials.append(material(name,c,.47))
hair.polygons.foreach_set('material_index',slots)
hair.polygons.foreach_set('use_smooth',[True]*len(faces))
locks=add('Chonmage',hair)
locks.rotation_euler.x=math.pi/2
locks.scale=(1/1600,)*3
locks.select_set(True)
bpy.context.view_layer.objects.active=locks
bpy.ops.export_scene.gltf(filepath=str(OUT/'chonmage.glb'),export_format='GLB',use_selection=True,export_animations=False,export_cameras=False,export_lights=False)
locks.parent=bpy.data.objects['head']
locks.rotation_euler.x=0
locks.scale=(1,1,1)
locks.select_set(False)
bpy.context.view_layer.objects.active=armature
scene.frame_set(1)
scene.render.film_transparent=False
def aim(obj,location,target):
    obj.location=location
    obj.rotation_euler=(Vector(target)-Vector(location)).to_track_quat('-Z','Y').to_euler()
for xyz,power,size,rgb in [((-2,-3,3),195,2,(1,.83,.72)),((2,-2,2),85,2,(.72,.8,1)),((1,2,3),310,1,(1,.62,.34))]:
    light=bpy.data.lights.new('Softbox','AREA')
    light.energy,light.size,light.color=power,size,rgb
    aim(add('Softbox',light),xyz,(0,0,1))
cam=add('Portrait',bpy.data.cameras.new('Portrait'))
cam.data.lens=60
aim(cam,(.25,-4.65,1.28),(0,0,1.13))
scene.camera=cam
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.region_3d.view_perspective='CAMERA'
        space.overlay.show_overlays=False
        space.shading.color_type='TEXTURE'
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'Samurai.blend'),compress=True)
