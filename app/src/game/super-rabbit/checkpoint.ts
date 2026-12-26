import { fresh, type Run } from './moves';
import { route } from './level';

const progress = (area: Pick<Run, 'foes' | 'items'>) => ({
    taken: area.items.map(i => i.taken), beaten: area.foes.map(f => f.beaten),
});

/** Only save progress. Rebuild geometry, timers, controls and actors from this version of the level. */
export function save(s: Run) {
    return JSON.stringify({ level: s.level, room: s.room, entrance: s.room < 0 ? s.doors.indexOf(s.checkpoint?.x ?? s.x) : s.room,
        charge: s.charge, hearts: s.hearts, relics: s.relics, weapon: s.weapon, scuba: s.scuba, carrots: s.carrots, gems: s.gems, coins: s.coins, kills: s.kills,
        forest: progress(s.forest ?? s), trail: s.forest && progress(s) });
}

export function restore(raw: string | null): Run | undefined {
    if (!raw) return;
    try {
        const data = JSON.parse(raw);
        const { level, room, entrance, relics, scuba, carrots, gems, coins, kills } = data;
        if (![level, room, entrance, carrots, gems, coins, kills].every(Number.isSafeInteger) || level < 1 ||
            room < -1 || room > 5 || entrance < 0 || entrance > 5 || typeof scuba !== 'boolean' ||
            !Array.isArray(relics) || new Set(relics).size !== relics.length ||
            !relics.every((i: number) => Number.isInteger(i) && i >= 0 && i < 5)) return;
        const s = fresh(level);
        if (['bolt', 'sling', 'blaster', 'bomb', 'grenade'].includes(data.weapon)) s.weapon = data.weapon;
        if (data.hearts === 2) s.hearts = 2;
        for (const key of ['glide', 'climb', 'swing', 'dive'] as const) {
            const n = data.charge?.[key];
            if (Number.isFinite(n) && n !== 0 && n >= -60 && n <= 10) s.charge[key] = n;
        }
        const load = (index: number, flags: ReturnType<typeof progress>) => {
            const area = route(level, index);
            if (area.items.length !== flags.taken.length || area.foes.length !== flags.beaten.length) throw Error('layout changed');
            area.items.forEach((item, i) => item.taken = flags.taken[i] === true);
            area.foes.forEach((foe, i) => foe.beaten = flags.beaten[i] === true);
            return area;
        };
        const forest = load(-1, data.forest);
        if (room >= 0) Object.assign(s, load(room, data.trail), { forest });
        else {
            Object.assign(s, forest);
            s.x = s.doors[entrance];
            s.h = s.standing = s.doorHeights[entrance];
        }
        return { ...s, relics, scuba, carrots, gems: gems + coins, coins: 0, kills, safe: 1.6, checkpoint: { x: s.x, h: s.h, time: 0 } };
    } catch { return; }
}
