const NAMES = { black: [0,0,0], white: [255,255,255], red: [255,0,0], green: [0,128,0], blue: [0,0,255], transparent: [0,0,0,0] };
function parse(v) {
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (NAMES[s]) { const [r,g,b,a=1] = NAMES[s]; return { r,g,b,a }; }
    let m = /^#([0-9a-f]{3,8})$/.exec(s);
    if (m) { let h = m[1]; if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
      if (h.length !== 6 && h.length !== 8) return null;
      return { r: parseInt(h.slice(0,2),16), g: parseInt(h.slice(2,4),16), b: parseInt(h.slice(4,6),16), a: h.length === 8 ? parseInt(h.slice(6,8),16)/255 : 1 }; }
    return null;
  }
  if (v && typeof v === 'object' && 'r' in v) return { r: v.r, g: v.g, b: v.b, a: v.a ?? 1 };
  return null;
}
export function colord(v) { const p = parse(v); return { isValid: () => !!p, rgba: p ?? { r:0,g:0,b:0,a:1 }, toHex() { return '#'; } }; }
export function extend() {}
export default function namesPlugin() {}
