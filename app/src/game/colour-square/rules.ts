// Cells are indexed in row-major order. Doubled x coordinates preserve half-cell offsets.
const template = ['PPBBRGG', 'PPPBRRG', 'PCCCRGG', 'VVVCLLL', 'OVVLLYY', 'OOVDDYY', 'OODDDYY'].join('');
export const colours = [0xff3289, 0x4467ff, 0xff343b, 0x78e329, 0x00caff, 0x993aed, 0xdcf321, 0xff791b, 0xffc42c, 0x0784ff];
export const keys = 'PBRGCVLOYD';
export interface Position {
    cells: number[];
    face: number;
}
export const xOf = (k: number) => 2 * (k % 7) + 1 - (Math.floor(k / 7) % 2);
const yOf = (k: number) => Math.floor(k / 7);
export const original = [...keys].map((key) => [...template].flatMap((c, i) => (c === key ? [i] : [])));

export function shape(id: number, face: number) {
    const points = original[id].map((k) => ({ x: xOf(k) * (face & 1 ? -1 : 1), y: yOf(k) * (face & 2 ? -1 : 1) }));
    if (face & 4) for (const p of points) [p.x, p.y] = [-2 * p.y, p.x / 2];
    const left = Math.min(...points.map((p) => p.x)),
        top = Math.min(...points.map((p) => p.y));
    return points.map((p) => ({ x: p.x - left, y: p.y - top })).sort((a, b) => a.y - b.y || a.x - b.x);
}

export const options = original.map((_, id) => {
    const out: Position[] = [];
    for (let face = 0; face < 4; face++) {
        const points = shape(id, face);
        for (let start = 0; start < 49; start++) {
            const cells = points.map((p) => {
                const y = yOf(start) + p.y;
                const col = (xOf(start) + p.x - points[0].x - 1 + (y % 2)) / 2;
                return y < 7 && col >= 0 && col < 7 && Number.isInteger(col) ? y * 7 + col : -1;
            });
            if (!cells.includes(-1)) out.push({ cells, face });
        }
    }
    return out;
});

export const levels = ['easy', 'six', 'medium', 'four', 'hard', 'two', 'one', 'empty'];
export const perLevel = 17;
export const levelOf = (index: number) => levels[Math.floor(index / perLevel)];
