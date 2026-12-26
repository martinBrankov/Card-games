import * as T from 'three';
import type { RabbitWeapon } from './RabbitKit';

const bark = 0x843d18, leather = 0x401c10, gold = 0xf6a72b, leaf = 0x71a519, gem = 0x10eeee;
type Point = [number, number, number];

function part(parent: T.Object3D, shape: T.BufferGeometry, color: number, pos: Point) {
    const mesh = new T.Mesh(shape, new T.MeshStandardMaterial({
        color, metalness: color === gold ? .54 : .05, roughness: color === gold ? .32 : .63,
        emissive: color === gem ? 0x007e89 : 0,
    }));
    mesh.position.set(...pos);
    parent.add(mesh);
    return mesh;
}
function oval(parent: T.Object3D, color: number, pos: Point, size: Point) {
    const mesh = part(parent, new T.SphereGeometry(1, 14, 10), color, pos);
    mesh.scale.set(...size);
    return mesh;
}
export function rod(parent: T.Object3D, color: number, radius: number, a: Point, b: Point) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a));
    const mesh = part(parent, new T.CylinderGeometry(radius, radius, axis.length(), 12), color, a);
    mesh.position.addScaledVector(axis, .5);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0), axis.normalize());
}
function leaves(group: T.Group, y: number, z: number) {
    for (const sign of [-1,1]) {
        oval(group, leaf, [sign*.067,y,z], [.055,.14,.046]).rotation.z = -sign*.69;
        oval(group, gold, [sign*.1,y-.085,z], [.035,.062,.062]);
        oval(group, gem, [sign*.125,y-.085,z], [.024,.038,.038]);
    }
}

/** Local Y is up and +Z is the muzzle. Zero is the centre of the grip. */
function arsenal() {
    const sling = new T.Group(), blaster = new T.Group(), bomb = new T.Group(), grenade = new T.Group(), bolt = new T.Group();
    rod(sling, bark, .052, [0,-.12,0], [0,.16,0]);
    for (const sign of [-1,1]) {
        const tip: Point = [sign*.135,.415,sign*.109];
        rod(sling, bark, .046, [0,.11,0], tip);
        oval(sling, gold, tip, [.062,.056,.062]);
        rod(sling, leather, .015, tip, [0,.32,-.17]);
    }
    oval(sling, bark, [0,.32,-.17], [.065,.052,.044]);
    leaves(sling,.185,0);
    rod(blaster, leather, .068, [0,-.1,-.055], [0,.16,.055]);
    rod(blaster, bark, .121, [0,.16,-.134], [0,.16,.4]);
    for (const z of [-.11,.26,.38]) rod(blaster, gold, .131, [0,.16,z], [0,.16,z+.035]);
    part(blaster, new T.OctahedronGeometry(.119), gem, [0,.16,.47]).scale.z=1.42;
    leaves(blaster,.26,.048);
    oval(bomb,bark,[0,.155,.1],[.181,.175,.181]);
    rod(bomb,gold,.187,[0,.129,.1],[0,.167,.1]);
    rod(bomb,leather,.056,[0,.3,.1],[0,.358,.1]);
    rod(bomb,gold,.018,[0,.35,.1],[0,.435,.194]);
    oval(bomb,0xff5616,[0,.435,.194],[.042,.042,.042]);
    oval(grenade,leather,[0,.15,.08],[.137,.202,.137]);
    for (let j=0;j<4;j++) for (let i=0;i<7;i++) {
        const a = i*2*Math.PI/7+j*.44, r = j===0 || j===3 ? .078 : .107;
        oval(grenade,j%2 ? 0xb45a17 : 0x864015,[r*Math.cos(a),.035+j*.077,.08+r*Math.sin(a)],[.06,.075,.06]).rotation.x=.34;
    }
    rod(grenade,gold,.088,[0,.297,.08],[0,.364,.08]);
    part(grenade,new T.TorusGeometry(.081,.015,6,16),gold,[0,.33,.2]).rotation.y=Math.PI/2;
    oval(bolt,gold,[0,0,0],[.106,.094,.084]);
    for (const sign of [-1,1]) oval(bolt,gem,[sign*.087,0,0],[.028,.06,.052]);
    return {sling,blaster,bomb,grenade,bolt};
}

export function rabbitEquipment(model: T.Group) {
    const gear = arsenal(), pack = new T.Group(), wings = new T.Group();
    model.getObjectByName('mixamorigSpine1')?.add(pack);
    pack.position.set(0,0,-.229);
    oval(pack,leather,[0,0,0],[.181,.2,.11]);
    oval(pack,bark,[0,0,-.025],[.17,.186,.114]);
    oval(pack,leaf,[0,.112,-.04],[.187,.09,.133]);
    for (const sign of [-1,1]) {
        oval(pack,gold,[sign*.156,.04,-.071],[.037,.044,.035]);
        rod(pack,leather,.026,[sign*.135,.09,0],[sign*.159,.151,.234]);
        for(let i=0;i<3;i++) {
            oval(wings, i===1 ? 0x95e3ff : 0xfff7cb,[sign*.175,i*.084,-.12-i*.066],[.069,.055,.24+i*.054]).rotation.x=.22+i*.19;
        }
    }
    model.getObjectByName('mixamorigHips')?.add(wings);
    const handGear = new T.Group();
    handGear.add(...Object.values(gear));
    const rotation = new T.Quaternion();
    const right = model.getObjectByName('mixamorigRightHand'), left = model.getObjectByName('mixamorigLeftHand');
    return (weapon: RabbitWeapon, facing: number, busy: boolean, swimming: boolean, jumping: boolean, cast: number) => {
        pack.visible = !swimming;
        wings.visible = jumping && !busy;
        const hand = facing > 0 ? left : right;
        handGear.visible = !busy && !!hand;
        if (!hand || busy) return;
        if (handGear.parent !== hand) hand.add(handGear);
        for (const [name, group] of Object.entries(gear)) group.visible = name === weapon;
        // Stabilise the barrel against wrist twist while the palm drives position.
        handGear.quaternion.copy(hand.getWorldQuaternion(rotation)).invert().multiply(model.quaternion);
        handGear.rotateX(-cast*.19);
    };
}
