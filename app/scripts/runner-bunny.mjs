// Bake the runner's little white rabbit on transparent 160 px squares. Run with Node and sharp.
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)('sharp');
import { fileURLToPath } from 'node:url';
const folder = fileURLToPath(new URL('../public/asset-packs/gold/games/runner/', import.meta.url));

// Hip, shoulder, hind toes, front toes, ear sweep, head pitch. Contact line y=147.
// Hind paws come forward under the chest, push off together, then trail through flight.
const stride = [
    [57,118,92,118, 85,143,109,142, 41, 5],
    [58,115,91,110, 67,143,102,134, 51,-4],
    [56,110,94,100, 39,142,111,118, 63,-8],
    [53,104,97,96,  18,127,129,111, 73,-5],
    [52,101,98,101, 19,110,137,119, 78, 3],
    [52,101,96,111, 35,117,131,140, 70, 9],
    [53,106,94,117, 65,130,113,143, 57, 9],
    [55,113,91,120, 89,139, 94,143, 44, 7],
];
const leap = [
    [57,112,90,94,  40,141, 98,116, 49,-15],
    [55,108,95,89,  20,133,117,103, 64,-12],
    [51,100,97,99,  19,112,133,116, 79,  0],
    [54,93, 93,109, 29,103,126,133, 71, 13],
    [57,97, 93,116, 66,123,112,142, 55, 11],
];
const rest = [56,117,86,114, 75,143,99,143, 19, 3];

function draw([hx,hy,sx,sy,bx,by,fx,fy,ears,tilt], lookBack) {
    const pitch = Math.atan2(sy-hy,sx-hx)*180/Math.PI;
    const length = Math.hypot(sx-hx,sy-hy);
    const paw = (x,y,w,angle,far) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="4.6" transform="rotate(${angle} ${x} ${y})" fill="url(#${far?'shade':'fur'})"/>`;
    function legs(far) {
        const d = far ? -7 : 0, back = bx - d, front = fx + d;
        const knee = hx + 11, ankle = back - 12;
        const elbow = sx - 8, wrist = front - 6;
        const fill = far ? '#b5a7a5' : 'url(#fur)';
        return `<g stroke="#755247" stroke-width="1.1" stroke-linejoin="round">
        <path d="M${hx-14} ${hy} Q${hx+2} ${hy-20} ${knee+7} ${hy+8}
          Q${knee+6} ${hy+17} ${ankle+2} ${by+3} L${ankle-6} ${by-5} L${hx-11} ${hy+9}Z" fill="${fill}"/>
        ${paw(back,by,13,back<hx?-12:0,far)}
        <path d="M${sx-9} ${sy-6} Q${elbow-10} ${sy+14} ${elbow} ${sy+17}
          L${wrist} ${fy+3} L${wrist+5} ${fy-4} Q${sx+3} ${sy+9} ${sx+8} ${sy}Z" fill="${fill}"/>
        ${paw(front,fy,9,front>sx+22?16:0,far)}</g>`;
    }
    function ear(x,y,a,far) {
        return `<g transform="translate(${x} ${y}) rotate(${-a})">
        <path d="M-5 3 C-12 -14 -8 -44 0 -45 Q14 -41 5 0Z" fill="url(#${far?'shade':'fur'})" stroke="#755247" stroke-width="1.4"/>
        <path d="M-2 -3 Q-7 -26 0 -39 Q8 -37 2 -4Z" fill="url(#pink)"/></g>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 160 160">
    <defs>
    <radialGradient id="fur" cx="47%" cy="28%" r="75%">
        <stop stop-color="#fff"/><stop offset=".47" stop-color="#fffcf3"/><stop offset=".8" stop-color="#eae1dc"/><stop offset="1" stop-color="#bcaeae"/>
    </radialGradient>
    <linearGradient id="shade" x2="0" y2="1"><stop stop-color="#eee7de"/><stop offset="1" stop-color="#988789"/></linearGradient>
    <linearGradient id="pink" x2="1" y2=".3"><stop stop-color="#b95851"/><stop offset=".65" stop-color="#ffa69b"/><stop offset="1" stop-color="#ffdbcd"/></linearGradient>
    </defs>
    <g transform="${lookBack?'translate(160 0) scale(-1 1)':''}">
    ${legs(true)}
    <g transform="translate(${hx} ${hy}) rotate(${pitch})">
        <circle cx="-24" cy="-6" r="11" fill="url(#fur)" stroke="#87584a"/>
        <path d="M-21 7 Q-29 -14 -9 -22 Q5 -29 ${length-14} -17
          Q${length+16} -21 ${length+15} 0 Q${length+18} 20 ${length-2} 20
          Q${length/2} 22 0 20 Q-17 20 -21 7Z" fill="url(#fur)" stroke="#775146" stroke-width="1.4"/>
    </g>
    ${legs(false)}
    <ellipse cx="${hx}" cy="${hy}" rx="21" ry="20" fill="url(#fur)"/>
    <ellipse cx="${sx-4}" cy="${sy+1}" rx="14" ry="15" fill="url(#fur)"/>
    <g transform="translate(${sx+13} ${sy-14}) rotate(${tilt})">
        ${ear(0,-12,ears-17,true)}
        ${ear(-8,-9,ears,false)}
        <path d="M-19 6 C-25 -14 -11 -24 4 -20 Q15 -17 18 -5
          Q28 5 20 10 Q13 20 -5 16 L-14 19 L-12 15 Q-19 15 -22 9 L-17 10Z"
          fill="url(#fur)" stroke="#896457" stroke-width="1.1"/>
        <ellipse cx="5" cy="-5" rx="6.3" ry="7.1" fill="#573127"/>
        <ellipse cx="5.6" cy="-5.5" rx="5" ry="5.7" fill="#22191c"/>
        <circle cx="7" cy="-8" r="2.1" fill="white"/>
        <ellipse cx="4" cy="5" rx="7" ry="3.7" fill="#ffb5a2" opacity=".56"/>
        <ellipse cx="15" cy="7" rx="7" ry="5" fill="#fffdf7"/>
        <path d="M18 1 Q24 -1 24 3 L21 6Z" fill="#cd6964"/>
        <path d="M21 6 Q19 10 16 8 M13 6 L-1 4 M14 8 L0 11" fill="none" stroke="#956c62" stroke-width=".8"/>
    </g></g></svg>`;
}
for (const [i, pose] of [...stride,...leap,rest].entries()) {
    await sharp(Buffer.from(draw(pose,i===13))).resize(160).webp({lossless:true}).toFile(folder+'hare'+String(i).padStart(2,'0')+'.webp');
}
