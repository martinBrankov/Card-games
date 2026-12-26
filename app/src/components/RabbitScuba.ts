import * as T from 'three';

/** Attach in rig space, so the seals turn with the face independently of the tank. */
export function rabbitScuba(model: T.Group) {
    const mask = new T.Group(), tank = new T.Group();
    model.getObjectByName('mixamorigHead')?.add(mask);
    model.getObjectByName('mixamorigSpine1')?.add(tank);
    const rubber = 0x142331, brass = 0xffab22;
    function part(parent: T.Group, shape: T.BufferGeometry, color: number, x: number, y: number, z: number) {
        const mesh = new T.Mesh(shape, new T.MeshStandardMaterial({color, roughness: color === rubber ? 0.66 : 0.28, metalness: 0.19}));
        mesh.position.set(x,y,z);
        parent.add(mesh);
        return mesh;
    }
    function hose(parent: T.Group, points: number[][], radius: number) {
        const path = new T.CatmullRomCurve3(points.map(([x,y,z]) => new T.Vector3(x,y,z)));
        part(parent,new T.TubeGeometry(path,24,radius,8),rubber,0,0,0);
    }
    mask.position.y = 0.145;
    part(mask,new T.CylinderGeometry(.259,.259,.062,32),rubber,0,0,0).scale.z = .95;
    for (const sign of [-1,1]) {
        const eye = new T.Group();
        mask.add(eye);
        eye.position.set(sign*.117,0,.207);
        eye.rotation.y = sign*.47;
        part(eye,new T.TorusGeometry(.117,.031,8,24),rubber,0,0,0).scale.y=.81;
        part(eye,new T.TorusGeometry(.105,.014,8,24),0x00e3dd,0,0,.029).scale.y=.81;
        const glass=part(eye,new T.SphereGeometry(1,20,12),0x28c9ff,0,0,.02);
        glass.scale.set(.102,.079,.031);
        glass.material.transparent=true;
        glass.material.opacity=.58;
        part(eye,new T.SphereGeometry(1,12,8),0xd6ffff,0,.045,.047).scale.set(.045,.009,.006);
        hose(tank,[[sign*.10,0,-.30],[sign*.19,.178,-.115],[sign*.155,.11,.14],[sign*.13,-.17,.145]],.029);
    }
    part(mask,new T.SphereGeometry(.052),rubber,0,-.123,.266);
    hose(mask,[[0,-.123,.266],[-.22,-.16,.19],[-.29,-.13,-.08],[-.17,-.065,-.28]],.024);
    tank.position.set(0,.01,-.015);
    part(tank,new T.CapsuleGeometry(.129,.33,6,20),brass,0,0,-.295);
    for(const y of [-.128,.128]) part(tank,new T.CylinderGeometry(.136,.136,.05,20),rubber,0,y,-.295);
    part(tank,new T.CylinderGeometry(.046,.046,.09,14),rubber,0,.304,-.295);
    part(tank,new T.CylinderGeometry(.064,.064,.03,14),0x19c3b9,0,.352,-.295);
    return {mask,tank};
}
