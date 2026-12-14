import * as T from 'three';

/** Apply the Warlord preview material to the rest mesh before playing any clips. */
export function dressWarlord(root: T.Group, ref: T.Texture, renderer: T.WebGLRenderer) {
    const head = root.getObjectByName('Head')!;
    const materials = new Map<T.Mesh, T.MeshStandardMaterial>();
    root.traverse((m) => {
        if (m instanceof T.SkinnedMesh) {
            m.frustumCulled = false;
            materials.set(m, m.material);
        }
    });
    ref.colorSpace = T.SRGBColorSpace;
    ref.flipY = false;
    ref.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const smooth = T.MathUtils.smoothstep;
    function remap(v: number, knots: number[]) {
        for (let j = 2; j < knots.length; j += 2)
            if (v <= knots[j]) return T.MathUtils.mapLinear(v, knots[j - 2], knots[j], knots[j - 1], knots[j + 1]);
        return knots[knots.length - 1];
    }
    for (const [mesh, mat] of materials) {
        const geo = mesh.geometry,
            p = geo.attributes.position,
            n = geo.attributes.normal,
            indices = geo.index!.array;
        const depth = new Float32Array(1254 * 1254).fill(-10);
        // Bind-space visibility prevents projection through sleeves, knee plates and back.
        const xx = (i: number) => 627 + 640 * p.getX(i),
            yy = (i: number) => 1231.16 - 640 * p.getY(i);
        for (let i = 0; i < indices.length; i += 3) {
            const a = indices[i],
                b = indices[i + 1],
                c = indices[i + 2];
            const x = xx(a),
                y = yy(a),
                bx = xx(b) - x,
                by = yy(b) - y,
                cx = xx(c) - x,
                cy = yy(c) - y,
                det = bx * cy - cx * by;
            if (Math.abs(det) < 0.001) continue;
            const xmax = x + Math.max(0, bx, cx),
                ymax = y + Math.max(0, by, cy);
            for (let row = Math.ceil(y + Math.min(0, by, cy)); row <= ymax; row++)
                for (let col = Math.ceil(x + Math.min(0, bx, cx)); col <= xmax; col++) {
                    const u = ((col - x) * cy - (row - y) * cx) / det,
                        v = (bx * (row - y) - by * (col - x)) / det;
                    if (u < 0 || v < 0 || u + v > 1) continue;
                    const k = row * 1254 + col;
                    depth[k] = Math.max(depth[k], p.getZ(a) * (1 - u - v) + p.getZ(b) * u + p.getZ(c) * v);
                }
        }
        const uv = new Float32Array(p.count * 3);
        const rows = [
            22, 5, 55, 40, 94, 71, 131, 110, 145, 123, 176, 154, 189, 166, 212, 190, 224, 205, 284, 264, 312, 290, 376, 354, 450, 430, 488,
            470, 522, 502, 550, 531, 670, 651, 780, 768, 838, 825, 942, 940, 1118, 1120, 1232, 1240,
        ];
        for (let i = 0; i < p.count; i++) {
            const x = xx(i),
                y = yy(i),
                z = p.getZ(i),
                dx = x - 627,
                ax = Math.abs(dx);
            const head = (1 - smooth(y, 203, 231)) * (1 - smooth(ax, 59, 86));
            const arm = smooth(ax, 135, 194) * (1 - smooth(y, 350, 410));
            const faceX = 626 + dx * remap(y, [20, 1, 92, 1.05, 145, 0.96, 177, 1, 190, 1.02, 222, 1.02, 1254, 1]);
            const bodyX = 627 + dx * remap(y, [0, 1, 277, 1, 377, 1.018, 511, 0.995, 672, 1.027, 823, 1.036, 950, 1.018, 1232, 1.015]);
            const sx = T.MathUtils.lerp(T.MathUtils.lerp(bodyX, faceX, head), x, arm);
            const sy = T.MathUtils.lerp(remap(y, rows), y - 17.5, arm);
            const gap = depth[Math.round(y) * 1254 + Math.round(x)] - z;
            const front = smooth(z, arm > 0.6 ? -0.061 : -0.018, arm > 0.6 ? 0.008 : 0.074);
            const mask = front * (1 - smooth(gap, 0.004, 0.023)) * smooth(n.getZ(i), -0.13, 0.44);
            uv.set([sx / 1254, sy / 1254, mask], 3 * i);
        }
        geo.setAttribute('conceptUV', new T.BufferAttribute(uv, 3));
        mat.onBeforeCompile = (shader) => {
            shader.uniforms.designMap = { value: ref };
            shader.vertexShader =
                'attribute vec3 conceptUV; varying vec3 vRef; varying vec3 vRest; varying float facing;\n' +
                shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    '#include <begin_vertex>\n vRef=conceptUV;vRest=position;facing=normalize(normalMatrix*mat3(skinMatrix)*vec3(0.,0.,1.)).z;',
                );
            shader.fragmentShader =
                'uniform sampler2D designMap; varying vec3 vRef; varying vec3 vRest; varying float facing;\n' +
                shader.fragmentShader
                    .replace(
                        '#include <map_fragment>',
                        `
   #include <map_fragment>
   vec4 paint=texture2D(designMap,vRef.xy);
   float face=smoothstep(1.53,1.61,vRest.y)*(1.-smoothstep(.085,.132,abs(vRest.x)));
      vec2 stepUV=vec2(1./1254.,0.);
   vec3 nearby=(texture2D(designMap,vRef.xy+stepUV).rgb+texture2D(designMap,vRef.xy-stepUV).rgb+texture2D(designMap,vRef.xy+stepUV.yx).rgb+texture2D(designMap,vRef.xy-stepUV.yx).rgb)*.25;
   paint.rgb=clamp(paint.rgb+(.18+.21*face)*(paint.rgb-nearby),0.,1.);
   float k=vRef.z*smoothstep(.35,.99,paint.a);

   float profile=1.-smoothstep(.55,.995,facing);
   float side=smoothstep(.031,.067,abs(vRest.x));
   float temple=side*smoothstep(1.59,1.63,vRest.y)*(1.-smoothstep(1.71,1.753,vRest.y))*smoothstep(.012,.065,vRest.z);
   float shine=smoothstep(.22,.62,paint.r);
   paint.rgb*=1.-temple*shine*(.19+.57*profile);
   k*=1.-temple*(.30+.70*(1.-smoothstep(.72,.99,facing)));
   vec3 cloth=diffuseColor.rgb;
   float hair=smoothstep(.068,.077,abs(vRest.x))*(1.-smoothstep(.094,.13,abs(vRest.x)))*smoothstep(1.618,1.643,vRest.y)*(1.-smoothstep(1.72,1.75,vRest.y))*(1.-smoothstep(.019,.032,vRest.z))*smoothstep(-.05,-.027,vRest.z);
   k*=1.-hair;
      float templeSeam=smoothstep(.047,.063,abs(vRest.x))*(1.-smoothstep(.068,.081,abs(vRest.x)))*smoothstep(1.663,1.694,vRest.y)*(1.-smoothstep(1.70,1.728,vRest.y))*smoothstep(.035,.05,vRest.z);
   cloth=mix(cloth,vec3(.44,.228,.143),templeSeam*.62);
   cloth=mix(cloth,vec3(.015,.009,.007),hair);

   float warm=smoothstep(.15,.55,(cloth.r-cloth.b)/max(.025,cloth.r));
   float red=warm*(1.-smoothstep(.19,.42,cloth.g/max(.001,cloth.r)));
   vec3 base=cloth*mix(vec3(1.12)+red*vec3(.46,-.21,-.18)+(warm-red)*vec3(.38,.17,-.16),vec3(1.11,.86,.75),face);
   diffuseColor.rgb=mix(base,paint.rgb,k*mix(.89,.97,face));
  `,
                    )
                    .replace(
                        '#include <normal_fragment_maps>',
                        '#include <normal_fragment_maps>\n normal=normalize(mix(normal,nonPerturbedNormal,.78*templeSeam));',
                    )
                    .replace(
                        '#include <opaque_fragment>',
                        `
   outgoingLight+=diffuseColor.rgb*(.066+.126*k);
   outgoingLight=mix(outgoingLight,paint.rgb,k*(.26+.13*face));
   outgoingLight=mix(outgoingLight,vec3(.318,.152,.092),templeSeam*.42);
   #include <opaque_fragment>
  `,
                    );
        };
    }

    // Recess the fused ear/strands in bind space, keeping the cheek and scalp continuous.
    for (const [mesh] of materials) {
        const g = mesh.geometry,
            p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i) * 1000,
                y = p.getY(i) * 1000,
                z = p.getZ(i) * 1000,
                u = Math.abs(x);
            if (y < 1606 || y > 1727 || u < 54 || u > 117 || z < -39 || z > 32) continue;
            const w = smooth(y, 1606, 1613) * (1 - smooth(y, 1701, 1727)) * smooth(z, -39, -18) * (1 - smooth(z, 21, 32));
            const limit = 52 + 24 * smooth(y, 1620, 1678) + 12 * smooth(y, 1690, 1724);
            p.setX(i, Math.sign(x) * (u - w * Math.max(0, u - limit)) * 0.001);
        }
        p.needsUpdate = true;
    }
    const details = new T.Group();
    root.add(details);
    function part(g: T.BufferGeometry, m: T.MeshStandardMaterial) {
        const o = new T.Mesh(g, m);
        details.add(o);
        materials.set(o, m);
        return o;
    }
    const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.71, side: T.DoubleSide });
    const dark = new T.MeshStandardMaterial({ color: 0x211917, roughness: 0.78 });
    const fine = new T.MeshStandardMaterial({ color: 0x392722, roughness: 0.74 });
    function fold(x: number, y: number, x0: number, y0: number, rx: number, ry: number) {
        return Math.exp(-(((x - x0) / rx) ** 2 + ((y - y0) / ry) ** 2));
    }
    for (const s of [-1, 1]) {
        const pos = [],
            rgb = [],
            idx = [],
            N = 96,
            M = 80;
        for (let j = 0; j <= M; j++)
            for (let i = 0; i <= N; i++) {
                const a = (i * 2 * Math.PI) / N,
                    b = (j * Math.PI) / M,
                    r = Math.sin(b),
                    d = Math.cos(b);
                const u = Math.cos(a) * r,
                    v = Math.sin(a) * r;
                const z = 1 + u * (17.6 + 3.7 * v - 1.6 * fold(v, 0, -0.52, 0, 0.26, 1)) - 6 * v,
                    y = 1680 + 32.0 * v;
                const rim = fold(r, 0, 0.865, 0, 0.122, 1) * smooth(v, -0.82, -0.3);
                const groove = fold(r, 0, 0.685, 0, 0.098, 1) * smooth(v, -0.66, -0.16);
                const ridge = fold(u, v, -0.34 + 0.68 * (v + 0.07) ** 2, -0.01, 0.16, 0.58);
                const branch = fold(u, v, 0.02, 0.28 - 0.38 * u, 0.36, 0.115);
                const tragus = fold(u, v, 0.49, -0.18, 0.19, 0.22);
                const bowl = fold(u, v, 0.086, -0.12, 0.34, 0.34);
                const canal = fold(u, v, 0.235, -0.19, 0.166, 0.151);
                const lobule = fold(u, v, 0.02, -0.7, 0.57, 0.3);
                const surface = smooth(d, 0, 0.32);
                const relief =
                    4.15 * rim -
                    1.6 * groove +
                    3.45 * ridge +
                    2.42 * branch +
                    4.9 * tragus -
                    4.1 * bowl -
                    3.7 * canal +
                    1.9 * lobule +
                    1.75 * fold(u, v, 0.21, -0.37, 0.15, 0.13) -
                    1.9 * fold(u, v, 0.36, -0.315, 0.096, 0.084) +
                    1.55 * fold(u, v, -0.13, 0.14 + 0.32 * u, 0.26, 0.073);
                const x = 79.4 - 0.35 * z + 3.2 * v + (d > 0 ? 9.5 : 15) * d + relief * surface;
                pos.push((s * x) / 1000, (y + (s < 0 ? -0.8 : 0)) / 1000, z / 1000);
                const light =
                    (0.93 + surface * (0.18 * rim - 0.31 * groove + 0.17 * ridge - 0.38 * bowl - 0.47 * canal + 0.08 * lobule)) *
                    (0.96 + 0.04 * Math.cos(23 * u + 17 * v) * Math.sin(31 * v - 7 * u));
                rgb.push(0.54 * light, 0.218 * light ** 1.18, 0.127 * light ** 1.21);
                const k = j * (N + 1) + i;
                if (j && i) idx.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1);
            }
        if (s > 0) idx.reverse();
        const ear = new T.BufferGeometry();
        ear.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        ear.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
        ear.setIndex(idx);
        ear.computeVertexNormals();
        part(ear, skin);
        // Two small groups of tapered locks sweeping over the helix.
        for (let l = 0; l < 8; l++) {
            const rear = l >= 5,
                j = rear ? l - 5 : l;
            const side = s === 1 ? 1 : -1;
            const offset = j * (rear ? 1.18 : 1.04);
            const tip = rear ? 1664 + 4 * j + 4 * side : 1648 + 6 * j - 4 * side;
            const path = new T.CatmullRomCurve3(
                [
                    [79, 1738, 24 - offset],
                    [89, 1720, 19 - offset],
                    [92.5, 1708, 15 - offset],
                    [94.2 + j * 0.25, 1697, (rear ? 1 : 11) - offset],
                    [rear ? 96 : 93.2, 1684, (rear ? -6 : 9) - offset + side],
                    [rear ? 94 : 90.7, (1684 + tip) * 0.5, (rear ? -10 : 11) - offset + side * 2],
                    [rear ? 89 : 85 + j * 0.43, tip, (rear ? -8 : 15) - offset + side * 2],
                ].map(([x, y, z], i) =>
                    new T.Vector3(s * (x + 0.48 * Math.sin(i + j)), y, z + 0.72 * Math.sin(i * 1.5 + l)).multiplyScalar(0.001),
                ),
            );
            const g = new T.TubeGeometry(path, 34, 0.001, 6, false),
                p = g.attributes.position;
            for (let j = 0; j <= 34; j++) {
                const center = path.getPointAt(j / 34);
                for (let h = 0; h <= 6; h++) {
                    const k = j * 7 + h;
                    const radius = (rear ? 0.78 : 1.03) * (1 - 0.09 * (l % 5)) * (1 - j / 34) ** 0.78 + 0.015;
                    const pt = new T.Vector3().fromBufferAttribute(p, k).sub(center).multiplyScalar(radius).add(center);
                    p.setXYZ(k, pt.x, pt.y, pt.z);
                }
            }
            part(g, l === 2 || l === 6 ? fine : dark);
        }

        // Loose, tapered sideburns sit in front of the ear rather than across its bowl.
        for (let l = 0; l < 5; l++) {
            const path = new T.CatmullRomCurve3(
                [
                    [81, 1727, 32],
                    [84, 1708, 27],
                    [82, 1687, 23],
                    [79, 1663, 21],
                    [76, 1642 + 2 * l, 18],
                    [72 + l, 1619 + 4 * l + 3 * s, 13 + l],
                ].map(([x, y, z], i) => new T.Vector3(s * (x + 0.48 * l + Math.sin(i + l)), y, z + 1.08 * l).multiplyScalar(0.001)),
            );
            const tube = new T.TubeGeometry(path, 30, 0.001, 6, false),
                p = tube.attributes.position;
            for (let j = 0; j <= 30; j++) {
                const center = path.getPointAt(j / 30);
                for (let h = 0; h <= 6; h++) {
                    const k = j * 7 + h;
                    const pt = new T.Vector3()
                        .fromBufferAttribute(p, k)
                        .sub(center)
                        .multiplyScalar((1.65 - l * 0.17) * (1 - j / 30) ** 0.73 + 0.025)
                        .add(center);
                    p.setXYZ(k, pt.x, pt.y, pt.z);
                }
            }
            part(tube, l === 3 ? fine : dark);
        }
    }
    root.updateMatrixWorld(true);
    head.attach(details);
}
