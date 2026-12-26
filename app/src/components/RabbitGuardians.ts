import * as T from 'three';

const ink = 0x221426, cream = 0xffecba, gold = 0xffa51b, cyan = 0x32e6ff;

/** Local origin at the feet. Articulated parts share the enemy pass and its depth buffer. */
export function guardian(level: number, flying: boolean) {
    const model = new T.Group(), body = new T.Group();
    model.add(body);
    const limbs: T.Group[] = [], feet: T.Mesh[] = [];
    const materials = new Map<number,T.MeshStandardMaterial>();
    const round = new T.SphereGeometry(1,14,10), point = new T.ConeGeometry(1,2,8);
    const facet = new T.DodecahedronGeometry(1);
    function shape(parent: T.Group, color:number, x:number,y:number,z:number, w:number,h:number,d:number, geometry:T.BufferGeometry=round) {
        let surface = materials.get(color);
        if (!surface) {
            surface = new T.MeshStandardMaterial({color,roughness:.43,metalness:color === gold ? .37 : .04,
                emissive:color===cyan?0x006fba:color===0xff36ae?0x940050:0});
            materials.set(color,surface);
        }
        const part = new T.Mesh(geometry,surface);
        part.scale.set(w,h,d);
        part.position.set(x,y,z);
        parent.add(part);
        return part;
    }
    const boar = level===2 && !flying, wasp = level===2 && flying;
    const ice = level===3 && !flying, owl = level===3 && flying;
    const crab = level===4 && !flying, fish = level===4 && flying;
    const knight = level===5 && !flying, watcher = level===5 && flying;
    const hide = boar ? 0x98391e : wasp ? gold : ice ? 0x317dc9 : owl ? 0xd8efff
        : crab ? 0xf83826 : fish ? 0xffae22 : knight ? 0x442469 : 0x6a22af;
    const middle = crab ? 28 : flying ? 42 : 38;
    shape(body,hide,0,0,0,crab?37:31,crab?19:30,boar?38:29,ice||knight?facet:round);
    if (boar) {
        shape(body,0xe98b62,0,-6,32,18,13,13);
        for(let i=0;i<5;i++) shape(body,0x54211b,0,28-i*3,12-i*10,10,14,11,point).rotation.x=-.64;
    } else if (wasp) {
        shape(body,ink,0,-2,-23,27,25,24);
        shape(body,gold,0,-3,-39,19,18,18);
        shape(body,ink,0,-3,-57,8,14,8,point).rotation.x=-Math.PI/2;
    } else if (ice) {
        for(let i=-1;i<=1;i++) shape(body,cyan,i*16,29,0,11,22-Math.abs(i)*7,11,point).rotation.z=-i*.44;
        shape(body,0x184678,0,-3,23,26,17,9,facet);
    } else if (owl) {
        shape(body,0x566db4,0,12,-4,33,22,25);
        shape(body,gold,0,-6,32,7,10,7,point).rotation.x=2.6;
    } else if (fish) {
        for(let i=0;i<11;i++) {
            const a = i*2*Math.PI/11;
            shape(body,0xff6821,30*Math.sin(a),30*Math.cos(a),0,6,12,7,point).rotation.z=-a;
        }
        shape(body,0xff5746,0,-9,30,10,7,7);
        shape(body,ink,0,-9,36,6,4,3);
    } else if (knight) {
        shape(body,0x281339,0,0,21,28,15,12);
        shape(body,0x8e51ca,0,17,0,34,19,32,facet);
        shape(body,0xff36ae,0,23,29,8,14,6,facet);
    } else if (watcher) {
        shape(body,cream,0,0,16,24,24,21);
        shape(body,0xff36ae,0,0,33,15,17,8);
        shape(body,ink,0,0,40,5,13,3);
        shape(body,0xffffff,4,6,43,3,3,2);
    }
    for (const side of [-1,1]) {
        const joint = new T.Group();
        joint.position.set(side*24, wasp?16:0, wasp?-13:0);
        joint.scale.x=side;
        body.add(joint);
        limbs.push(joint);
        if (!watcher) {
            const y = crab?17:4, z = crab?17:ice||knight?31:26;
            if (crab || owl) shape(body,crab?0xbc151d:0xf9fcff,side*13,y,z-4,14,14,11);
            shape(body,ice?cyan:knight?0xff36ae:cream,side*12,y,z,10,10,7);
            shape(body,ink,side*11,y,z+6,4,7,3);
            shape(body,0xffffff,side*11+1,y+3,z+9,1.8,2,1.5);
            shape(body,ink,side*13,y+8,z+5,14,3.8,4).rotation.z=side*.37;
        }
        if (boar) {
            shape(body,ink,side*7,-5,44,3.5,5,2);
            shape(body,cream,side*20,-8,32,6,13,6,point).rotation.z=-side*.28;
            shape(body,hide,side*23,22,3,10,16,8,point).rotation.z=-side*.75;
        }
        if (knight || watcher || owl) shape(body,owl?0x657ec7:gold,side*23,28,6,10,19,9,point).rotation.z=-side*.54;
        if (wasp) {
            shape(body,ink,side*12,32,8,2,12,2).rotation.z=-side*.46;
            shape(body,ink,side*17,42,8,4,4,4);
        }
        if (flying) {
            for(let i=0;i<3;i++) shape(joint,wasp?0xb7f7ff:fish?0xff6742:owl?(i===0?0x5577bf:0xe9ffff):i===0?0x341454:0x9c47df,
                15-i*2,-i*6,0,22-i*3,6,10).rotation.z=.22-i*.23;
        } else {
            if (crab) {
                shape(joint,hide,15,4,0,21,5,6).rotation.z=.51;
                for (const sign of [-1,1]) shape(joint,0xff5532,27,17,sign*6,12,15,7).rotation.x=sign*.28;
            } else if (!boar) {
                shape(joint,hide,10,-3,0,13,17,13,facet);
                shape(joint,ice?cyan:gold,12,-14,5,12,6,13,facet);
                shape(joint,ice?0x629bea:0x75439d,12,-20,11,14,12,14,facet);
            }
            for (let i=0;i<(crab?3:2);i++) feet.push(shape(model,crab?0xd83618:ice?0x2353a2:ink,
                side*(crab?30:16),8,i*17-11,crab?12:11,8,10));
        }
    }
    return {
        model,
        pose(time:number, close:boolean) {
            const wave = Math.sin(time*(close?15:9));
            body.position.y = middle+Math.abs(wave)*3;
            body.rotation.x = close ? .17+.14*wave : .045*wave;
            limbs.forEach((limb,i) => {
                limb.rotation.z = (i?1:-1)*(flying ? .21+.82*Math.sin(time*(wasp?28:12)) : crab ? .34*wave : .12);
                limb.rotation.x = flying ? 0 : (close?-.96:0)+(i?1:-1)*wave*.45;
            });
            feet.forEach((foot,i) => foot.position.y=8+Math.max(0,Math.sin(time*9+i*2.7))*6);
        },
        dispose() {
            for (const geometry of [point,round,facet]) geometry.dispose();
            materials.forEach(m=>m.dispose());
        },
    };
}
