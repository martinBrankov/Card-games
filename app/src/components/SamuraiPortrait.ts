import * as T from 'three';

// Portrait landmarks in the 1254 px source. Rows describe front width, cheek
// depth and the changing centre of the jaw relative to the cervical pivot.
const contours = [
    [-220, 1, 1, -17, -18],
    [-205, 175, 62, -13, -86],
    [-155, 293, 110, -6, -128],
    [-75, 371, 143, 1, -163],
    [0, 407, 157, 8, -174],
    [110, 434, 168, 4, -185],
    [294, 424, 174, 3, -190],
    [420, 412, 167, 4, -187],
    [512, 409, 163, 6, -181],
    [608, 394, 160, 9, -174],
    [730, 365, 145, 17, -159],
    [882, 324, 128, 26, -115],
    [967, 275, 111, 42, -56],
    [1040, 218, 87, 65, 3],
    [1120, 157, 63, 86, 54],
    [1182, 59, 25, 105, 91],
    [1199, 1, 1, 109, 108],
];
const bell = (v: number) => Math.exp(-v * v);
function surface(x: number, y: number, side: number) {
    const cheek = Math.abs(x);
    const nose =
        bell(x / 56) * (24 * bell((y - 573) / 147) + 28 * bell((y - 673) / 58)) +
        22 * bell((cheek - 64) / 34) * bell((y - 704) / 36);
    const orbit = bell((cheek - 161) / 88) * (12 * bell((y - 399) / 42) - 14 * bell((y - 482) / 44));
    const muscle =
        12 * bell((cheek - 214) / 98) * bell((y - 572) / 87) +
        bell(x / 159) * (16 * bell((y - 825) / 87) + 24 * bell((y - 1063) / 114));
    return side * (nose + orbit + muscle);
}
export function portraitHead(parent: T.Group, map: T.Texture, profile: T.Texture) {
    const material = new T.MeshStandardMaterial({
        map,
        roughness: 0.69,

        emissive: 0x251712,
        emissiveIntensity: 0.19,
    });
    // Blend in object space so the hairline and ear stay fixed when the
    // camera moves. Both colour maps are decoded into linear light first.
    material.onBeforeCompile = (shader) => {
        shader.uniforms.profileMap = { value: profile };
        shader.vertexShader =
            'attribute vec3 portraitUV; varying vec3 vPortrait; varying vec3 vHead;\n' +
            shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvPortrait=portraitUV; vHead=position;');
        shader.fragmentShader =
            'uniform sampler2D profileMap; varying vec3 vPortrait; varying vec3 vHead;\n' +
            shader.fragmentShader.replace(
                '#include <map_fragment>',
                `
                vec4 skin = mix(texture2D(map,vMapUv),texture2D(profileMap,vPortrait.xy),vPortrait.z);
                float crown = smoothstep(336.0,381.0,vHead.y+0.001*vHead.x*vHead.x);
                float nape = (1.0-smoothstep(-98.0,-52.0,vHead.z))*smoothstep(84.0,143.0,vHead.y);
                float hair = max(crown,nape);
                vec2 flow = vec2(492.0+vHead.x*1.48, 265.0+(vHead.y-300.0)*0.46+vHead.z*0.49);
                diffuseColor *= mix(skin,texture2D(profileMap,vec2(flow.x,1254.0-flow.y)/1254.0),hair);
                `,
            );
    };
    const sideUV: number[] = [];
    const geo = new T.BufferGeometry(),
        vertices: number[] = [],
        closed: number[] = [],
        focused: number[] = [],
        exhale: number[] = [],
        uv: number[] = [],
        indices: number[] = [];
    const rows = 188,
        cols = 208;
    for (let i = 0; i <= rows; i++) {
        const y = (1419 * i) / rows - 220;
        const k = contours.findIndex((r, n) => n > 0 && r[0] >= y);
        const a = contours[k - 1],
            b = contours[k];
        const at = (index: number) => T.MathUtils.lerp(a[index], b[index], (y - a[0]) / (b[0] - a[0]));
        for (let j = 0; j <= cols; j++) {
            const angle = 2 * Math.PI * (j / cols - 0.5),
                c = Math.cos(angle),
                x = at(1) * Math.sin(angle);
            const z = c > 0 ? at(3) + at(2) * Math.pow(c, 0.68) + surface(x, y, c) : at(3) + (at(3) - at(4)) * c;
            const sy = 162 + 0.788 * y;
            const sx = 560 + 2.7 * z;
            const ear = bell((sx - 507) / 81) * bell((sy - 620) / 132);
            const width = x * (0.307 + 0.041 * ear);
            const blend = Math.max(1 - T.MathUtils.smoothstep(c, 0.41, 0.8), 1 - T.MathUtils.smoothstep(y, -12, 28));
            const scalp = 1 - T.MathUtils.smoothstep(y, -175, 65);
            const sideX = T.MathUtils.clamp(sx, 166 + scalp * 242, 914 - scalp * 148);
            const sideY = Math.max(71, sy);
            sideUV.push(sideX / 1254, 1 - sideY / 1254, blend);
            const h = 372 - y * 0.285;
            vertices.push(width, h, z);
            // Upper lid folds down over the eye, the lower lid rises slightly.
            const eye = 1 - T.MathUtils.smoothstep(Math.abs(Math.abs(x) - 161), 53, 103);
            const lid = Math.max(0, c) * eye * T.MathUtils.smoothstep(y, 416, 461) * (1 - T.MathUtils.smoothstep(y, 505, 547));
            closed.push(width, h + lid * (y - 497) * 0.28, z + 2 * lid);
            const front = T.MathUtils.smoothstep(c, 0.2, 0.8);
            const brow = front * bell((Math.abs(x) - 103) / 120) * bell((y - 384) / 60);
            const cheeks = front * bell((Math.abs(x) - 214) / 109) * bell((y - 580) / 90);
            const jaw = front * T.MathUtils.smoothstep(y, 842, 996);
            const lips = front * bell(x / 144) * bell((y - 887) / 42);
            focused.push(width - Math.sign(x) * 2.6 * brow, h - 4.3 * brow + 3.1 * cheeks, z + 1.9 * brow + 2.6 * cheeks);
            exhale.push(width + Math.sign(x) * 1.6 * lips, h - 5.8 * jaw - 2.6 * lips, z - 2.7 * jaw + 1.8 * lips);
            uv.push((646 + x) / 1254, 1 - y / 1254);
            if (i && j) {
                const p = i * (cols + 1) + j;
                indices.push(p - cols - 2, p - 1, p, p - cols - 2, p, p - cols - 1);
            }
        }
    }
    geo.setAttribute('portraitUV', new T.Float32BufferAttribute(sideUV, 3));
    geo.setIndex(indices);
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.morphAttributes.position = [closed, focused, exhale].map((points, i) => {
        const attr = new T.Float32BufferAttribute(points, 3);
        attr.name = ['Blink', 'Focus', 'Exhale'][i];
        return attr;
    });
    geo.computeVertexNormals();
    const face = new T.Mesh(geo, material);
    parent.add(face);
    // Neck uses the same profile map, with a darker underside beneath the jaw.
    const neck = new T.CylinderGeometry(89, 113, 207, 64, 24, true);
    const { position, uv: neckUV } = neck.attributes;
    for (let i = 0; i < position.count; i++) {
        const z = position.getZ(i),
            h = position.getY(i);
        const taper = T.MathUtils.smoothstep(h, 18, 92);
        const x = position.getX(i);
        const tendon = bell((Math.abs(x) - 48 - 0.31 * h) / 14) * T.MathUtils.smoothstep(z, 0, 50);
        const throat = bell(x / 23) * bell((h - 3) / 26) * T.MathUtils.smoothstep(z, 0, 45);
        position.setXYZ(i, x * (1 - 0.19 * taper), h, z * (1 - 0.18 * taper) + 6 * tendon + 8 * throat);
        neckUV.setXY(i, (551 + z * 1.93) / 1254, 1 - (1053 - h * 1.08) / 1254);
    }
    neck.computeVertexNormals();
    const throat = new T.Mesh(neck, new T.MeshStandardMaterial({ map: profile, color: 0xab9894, roughness: 0.87 }));
    throat.position.set(0, 40, -14);
    parent.add(throat);
    return face;
}
