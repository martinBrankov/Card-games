/** Run with node tools/check/logic.mjs dice. */
import { diePose, faceValues } from '../../../src/components/diceMotion';

function check(ok: boolean, what: string) {
    if (!ok) throw new Error(what);
}

for (let value = 1; value <= 6; value++) {
    const faces = faceValues(value);
    check(new Set(faces).size === 6 && faces[4] === value, 'one of each face with the rolled value on +z');
    for (let k = 0; k < 6; k += 2) check(faces[k] + faces[k + 1] === 7, 'opposite faces');
}

for (let count = 1; count <= 4; count++) {
    for (let i = 0; i < count; i++) {
        for (const variation of [0, 0.5, 1]) {
            for (let frame = 0; frame <= 100; frame++) {
                const { axes, height, x, y } = diePose(frame / 100, i, count, variation);
                check(height >= -1e-8 && height < 1.3, 'bounded flight');
                axes.forEach((normal, k) => {
                    const u = axes[(k + 1) % 3], v = axes[(k + 2) % 3];
                    check(Math.abs(Math.hypot(normal.x, normal.y, normal.z) - 1) < 1e-8, 'unit axes');
                    check(Math.abs(u.x * v.y - u.y * v.x - normal.z) < 1e-8, 'projected face area and winding');
                });
                if (frame === 100) {
                    check(Math.abs(x) + Math.abs(y) + Math.abs(height) < 1e-8, 'settled on the intended spot');
                    check(axes[2].z > 0.95, 'result face fully readable');
                }
            }
        }
    }
}
console.log('✓ Dice: all six results, rigid rotation, projection and landing for one to four dice');
