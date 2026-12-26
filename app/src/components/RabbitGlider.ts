import { rod } from './RabbitEquipment';
import * as T from 'three';

/** Fold the painted leaf sail around the ridge. The bamboo bar passes through the palms,
 * while the stays recede behind the ears. All three share the hero's depth buffer. */
export function rabbitGlider(image: HTMLImageElement) {
    const map = new T.Texture(image);
    map.flipY = false;
    map.repeat.y = -1;
    map.offset.y = 1;
    map.colorSpace = T.SRGBColorSpace;
    map.needsUpdate = true;
    const geometry = new T.PlaneGeometry(1, 1, 40, 32);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + 0.5, v = 0.5 - p.getY(i);
        const ridge = 0.24 + 0.18 * u;
        const depth = v > 0.82 ? -0.07 : v > 0.59 ? -0.46 : 0.55 - 1.65 * Math.abs(v - ridge);
        p.setXYZ(i, (u - 0.58) * 4.12, (0.887 - v) * 2.58, depth);
    }
    const sail = new T.Mesh(geometry, new T.MeshBasicMaterial({ map, alphaTest: 0.42, side: T.DoubleSide }));
    // Solid bamboo control bar and two triangulated stays under the folded leaf.
    rod(sail, 0x91441b, .061, [-.62,-.06,.01], [.63,.064,.01]);
    for (const side of [-1,1]) {
        const end: [number,number,number] = [side*.59,side*.06,0];
        rod(sail, 0xb46923, .036, end, [-.09,.94,-.44]);
        rod(sail, 0xffbb39, .075, [side*.52,side*.052,.01],end);
        rod(sail, 0x633117, .024, end, [side*1.14,1.21,-.51]);
    }
    sail.name = 'LeafGlider';
    sail.visible = false;
    return sail;
}
