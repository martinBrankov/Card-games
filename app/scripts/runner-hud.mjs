// Bake the autumn branch at triple resolution with Node and sharp.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const sharp = createRequire(import.meta.url)('sharp');

const gradient = (id, colours) => `<linearGradient id="${id}" x2="0" y2="1">${colours.map((v,i)=>`<stop offset="${i/(colours.length-1)}" stop-color="#${v}"/>`).join('')}</linearGradient>`;
const branch = 'M-2 43 Q15 49 34 49 L66 50 Q88 53 101 49 Q108 47 115 50 Q141 55 163 53 C194 50 208 58 231 53 Q241 50 249 52 Q277 56 303 54 L329 51 Q344 47 361 39 Q350 48 330 55 Q294 61 251 58 Q240 56 231 59 C193 64 186 58 159 61 Q132 63 108 58 Q91 62 70 60 L33 61 Q16 60 -2 65Z';
const twigs = [
    'M-2 49 Q8 45 12 27 Q14 39 5 52Z',
    'M89 54 Q106 47 117 27 Q116 38 110 43 Q122 40 136 32 Q130 40 107 47 L102 54Z',
    'M202 57 Q229 51 228 33 L231 45 Q241 41 246 34 Q244 42 231 48 L222 56Z',
    'M319 55 Q342 49 352 57 L338 55 Q326 55 317 57Z',
];
const leaves = [
    [11,33,-12,.57,'gold'], [9,40,-53,.49,'red'],
    [114,33,-26,.83,'red'], [115,32,31,.6,'gold'], [124,40,67,.85,'orange'],
    [103,50,-62,.58,'gold'], [122,42,128,.5,'red'],
    [228,38,-53,.7,'orange'], [229,39,12,.87,'gold'], [239,42,50,.72,'red'],
    [234,47,83,.48,'orange'], [347,46,-7,.6,'orange'], [339,54,123,.68,'gold'],
];
const foliage = leaves.map(([x,y,a,s,tint])=>`<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">
<path d="M0 0 L-10 -3 -8 -5 -13 -10 -8 -10 -8 -14 -4 -11 -5 -19 -2 -17 0 -25 3 -17 6 -19 4 -11 9 -15 8 -11 13 -11 9 -5 11 -4Z" stroke="#943312" stroke-width=".7" fill="url(#${tint})"/>
<path d="M0 0L0 -23 3 -16 5 -18 3 -10 8 -13 7 -9 12 -10 7 -5Z" fill="#ffef80" opacity=".24"/>
<path d="M0 3V-21 M-10 -9L0 -2 10 -9 M-4 -16L0 -9 4 -16" fill="none" stroke="#ffe59e" stroke-width=".8" opacity=".78"/>
</g>`).join('');
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="210" viewBox="0 0 360 70">
<defs>
${gradient('bark',['f6b55b','ad5925','793812','4e230e','29130c'])}
${gradient('red',['ff8f2f','d9340a','8f1d09'])}
${gradient('orange',['ffd262','ff700a','b12f08'])}
${gradient('gold',['fff099','ffbe18','d95b0c'])}
</defs>
<g stroke="#532610" stroke-width=".85" stroke-linejoin="round">
<path d="${branch}" fill="url(#bark)"/>
${twigs.map(d=>`<path d="${d}" fill="url(#bark)"/>`).join('')}
</g>
<g fill="none" stroke-linecap="round">
<path stroke="#f9bd67" stroke-width="1.3" d="M0 45Q23 52 48 51 T91 52 M115 51 Q141 56 160 54 M247 53 Q279 57 302 55 L327 52 M208 55Q226 51 228 42"/>
<path stroke="#32150b" stroke-width="1.4" d="M-1 59 Q21 54 38 57 T71 57 M53 54 Q75 58 95 54 M115 56 Q135 61 167 57 M209 59Q230 57 239 54 M257 56Q289 60 313 55"/>
<path stroke="#e89742" stroke-width=".8" d="M3 52Q16 56 36 54 M72 58L93 57 M100 51L112 42 M121 58L145 60 M219 58L239 53 M311 56L332 52"/>
</g>
${foliage}
</svg>`;
await sharp(Buffer.from(svg)).webp({lossless:true}).toFile(fileURLToPath(new URL('../public/asset-packs/gold/games/runner/autumn-hud.webp',import.meta.url)));
