// Bake the autumn scoreboard at triple resolution with Node and sharp.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const sharp = createRequire(import.meta.url)('sharp');
const path = 'M32 13 H122 Q145 13 158 20 H202 Q215 13 238 13 H328 C365 13 365 57 328 57 H238 Q215 57 202 50 H158 Q145 57 122 57 H32 C-5 57 -5 13 32 13Z';
const gradient = (id, colours) => `<linearGradient id="${id}" x2="0" y2="1">${colours.map((v,i)=>`<stop offset="${i/(colours.length-1)}" stop-color="#${v}"/>`).join('')}</linearGradient>`;
const leaves = [[150,35,-48,1.05],[135,38,-80,0.82],[140,34,-8,0.74],[127,39,-40,0.72],[152,35,-111,1.1],[141,39,-142,0.75],[129,38,-113,0.63],[113,40,-62,0.52]];
const spray = leaves.map(([x,y,a,s],i)=>`<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">
<path d="M0 1 Q-8 -3 -12 -10 L-6 -9 -9 -18 -3 -14 0 -25 4 -14 10 -18 6 -9 12 -10 Q9 -4 0 1Z" stroke="#632109" stroke-width="1" fill="url(#${i%3?'red':'amber'})"/>
<path d="M0 1V-22 M0 -5L-9 -9 M0 -5L9 -9 M0 -10L6 -15 M0 -10L-6 -15" fill="none" stroke="#ffda75" stroke-width=".75" opacity=".8"/>
</g>`).join('');
const grain = Array.from({length:42},(_,i)=>`<path d="M0 ${i+14} q52 ${5*Math.sin(i/3)} 98 0 t92 0 t98 0 t82 0" fill="none" stroke="${i%3?'#1f0902':'#ee9940'}" stroke-width=".58" opacity=".15"/>`).join('');
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="210" viewBox="0 0 360 70">
<defs>
${gradient('rim',['fff8bd','ec9e37','9c4a0f','ffe998','ab5113'])}
${gradient('wood',['985022','54220e','30150e','48190c','6f3618'])}
${gradient('red',['ffbd38','cc3909','731408'])}
${gradient('amber',['fff087','f59814','9e3309'])}
<clipPath id="board"><path d="${path}"/></clipPath></defs>
<path d="${path}" transform="translate(0 2)" stroke="#482311" stroke-width="5" fill="#38180c"/>
<path d="${path}" fill="url(#wood)" stroke="url(#rim)" stroke-width="3"/>
<g clip-path="url(#board)">${grain}</g>
<path d="M25 17H123 M25 53H123 M237 17H335 M237 53H335" stroke="#f4b859" stroke-width=".6" opacity=".65"/>
${spray}<g transform="translate(360 0) scale(-1 1)">${spray}</g>
<circle cx="180" cy="36" r="32" fill="#381605" stroke="#491f09" stroke-width="2"/>
<circle cx="180" cy="35" r="30" fill="url(#wood)" stroke="url(#rim)" stroke-width="3"/>
<circle cx="180" cy="35" r="26.5" fill="#33160a" stroke="#e4a948" stroke-width="1" stroke-dasharray="1 2"/>
</svg>`;
await sharp(Buffer.from(svg)).webp({lossless:true}).toFile(fileURLToPath(new URL('../public/asset-packs/gold/games/runner/autumn-hud.webp',import.meta.url)));
