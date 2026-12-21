// When the personas (personas.mjs) are online: a plan for each day of Sofia's calendar. Every persona plays 1–4 hours a
// day in 1–3 sittings, mostly at its time of day (evening people in the evening, night owls after midnight…); the plan
// then makes sure that at no moment fewer than `floor` of them are online (Martin: „минимум 30–40 играча“), by giving
// a few more sittings to those who still have time left that day – night owls first at night. A persona is offline
// outside its sittings. The plan of a day is the same every time it is made (seeded by the day), so a restart changes
// nothing.
import { between, clamp, normal, seeded, weighted } from './personas.mjs';

export const SLOT_MS = 5 * 60_000;
export const ZONE = 'Europe/Sofia';
const MIN_MINUTES = 60;
const MAX_MINUTES = 240;
const MAX_SITTINGS = 4;
/** The shortest sitting and the least time between two of one persona (slots of 5 minutes). */
const MIN_SLOTS = 4;
const GAP_SLOTS = 4;

/** How likely each hour (0–23, Sofia) is for the start of a sitting, by time of day. */
const HOURS = {
    evening: [1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 3, 4, 6, 9, 12, 14, 14, 11, 5],
    afternoon: [0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 4, 6, 9, 11, 12, 11, 8, 6, 5, 4, 3, 2, 1],
    midday: [0, 0, 0, 0, 0, 0, 1, 2, 3, 5, 7, 10, 13, 12, 9, 6, 4, 3, 3, 3, 3, 2, 1, 0],
    morning: [0, 0, 0, 0, 0, 1, 5, 10, 12, 11, 8, 6, 5, 4, 3, 3, 3, 3, 3, 3, 3, 2, 1, 0],
    night: [10, 9, 7, 5, 3, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 3, 4, 6, 8, 11, 12],
    any: [2, 1, 1, 1, 1, 1, 2, 3, 4, 4, 5, 5, 6, 6, 5, 5, 5, 6, 7, 8, 8, 7, 5, 3],
};

/** Minutes the zone is ahead of UTC at `ms`. */
function offsetAt(ms, zone = ZONE) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(ms));
    const get = (type) => Number(parts.find((p) => p.type === type).value);
    return Math.round((Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - Math.floor(ms / 1000) * 1000) / 60000);
}

/** The Sofia day that `ms` falls in: its date key (YYYY-MM-DD), start and end (23 or 25 hours long on clock changes). */
export function dayOf(ms, zone = ZONE) {
    const local = new Date(ms + offsetAt(ms, zone) * 60000);
    const [y, m, d] = [local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()];
    const midnight = (yy, mm, dd) => {
        let guess = Date.UTC(yy, mm, dd) - offsetAt(Date.UTC(yy, mm, dd), zone) * 60000;
        guess = Date.UTC(yy, mm, dd) - offsetAt(guess, zone) * 60000;
        return guess;
    };
    const start = midnight(y, m, d);
    const end = midnight(y, m, d + 1);
    const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return { key, start, end };
}

/** The hour of the day (Sofia) of slot `slot`. */
const hourOf = (slot) => Math.floor((slot * 5) / 60) % 24;

/** A persona's own sittings for the day: [start slot, end slot) pairs, by its habits, without the floor. */
function ownSittings(persona, day, slots) {
    const random = seeded(day + ':' + persona.key);
    const minutes = clamp(Math.round(persona.minutes * Math.exp(normal(random, 0, 0.22))), MIN_MINUTES, MAX_MINUTES);
    let count = clamp(persona.sessions + (random() < 0.25 ? (random() < 0.5 ? -1 : 1) : 0), 1, 3);
    count = Math.min(count, Math.floor(minutes / (MIN_SLOTS * 5)));
    const shares = Array.from({ length: count }, () => 0.5 + random());
    const sum = shares.reduce((a, b) => a + b, 0);
    const lengths = shares.map((s) => Math.max(MIN_SLOTS, Math.floor((minutes / 5) * (s / sum))));
    const weights = HOURS[persona.chrono] ?? HOURS.any;
    const sittings = [];
    for (const length of lengths) {
        for (let attempt = 0; attempt < 12; attempt++) {
            const hour = Number(weighted(random, Object.fromEntries(weights.map((w, h) => [h, w]))));
            const start = clamp(hour * 12 + Math.floor(random() * 12), 0, slots - length);
            const end = start + length;
            if (sittings.some(([s, e]) => start < e + GAP_SLOTS && end + GAP_SLOTS > s)) continue;
            sittings.push([start, end]);
            break;
        }
    }
    return sittings.sort((a, b) => a[0] - b[0]);
}

const usedSlots = (sittings) => sittings.reduce((sum, [s, e]) => sum + e - s, 0);

/**
 * The plan of the day `when` falls in for `personas`: `sittings` (persona key → [start ms, end ms) pairs), the day,
 * `low` = the fewest online at any moment, `count(ms)` = how many are online then. `floor`: the fewest online wanted.
 */
export function planDay(personas, when, { floor = 0, zone = ZONE } = {}) {
    const day = dayOf(when, zone);
    const slots = Math.round((day.end - day.start) / SLOT_MS);
    const plan = new Map(personas.map((p) => [p.key, ownSittings(p, day.key, slots)]));
    const counts = new Array(slots).fill(0);
    for (const sittings of plan.values()) for (const [s, e] of sittings) for (let i = s; i < e; i++) counts[i]++;
    const random = seeded(day.key + ':floor');
    // Top up the quiet hours: from the first slot below the floor, a sitting of someone who still has time today.
    for (let slot = 0; slot < slots; slot++) {
        while (counts[slot] < floor) {
            const candidates = [];
            for (const persona of personas) {
                const sittings = plan.get(persona.key);
                const left = MAX_MINUTES / 5 - usedSlots(sittings);
                if (left < MIN_SLOTS || sittings.some(([s, e]) => slot >= s && slot < e)) continue;
                // A sitting that just ended can go on; a new one needs room and a free place among at most four.
                const before = sittings.find(([, e]) => e <= slot && slot - e < GAP_SLOTS);
                const after = sittings.find(([s]) => s > slot && s - slot < MIN_SLOTS + GAP_SLOTS);
                if (!before && (after || sittings.length >= MAX_SITTINGS)) continue;
                const next = sittings.find(([s]) => s > slot);
                const room = Math.min(left - (before ? slot - before[1] : 0), slots - slot, next ? next[0] - GAP_SLOTS - slot : Infinity);
                if (room < 1 || (!before && room < Math.min(MIN_SLOTS, slots - slot))) continue;
                const fit = (HOURS[persona.chrono] ?? HOURS.any)[hourOf(slot)] + 0.5;
                candidates.push({ sittings, room, before, score: fit * (0.5 + random()) * (before ? 2 : 1) });
            }
            if (!candidates.length) break;
            const { sittings, room, before } = candidates.reduce((a, b) => (b.score > a.score ? b : a));
            const length = Math.min(room, Math.round(between(random, 6, 15)));
            if (before) {
                for (let i = before[1]; i < slot; i++) counts[i]++;
                before[1] = slot + length;
            } else {
                sittings.push([slot, slot + length]);
                sittings.sort((a, b) => a[0] - b[0]);
            }
            for (let i = slot; i < slot + length; i++) counts[i]++;
        }
    }
    const sittings = new Map([...plan].map(([key, list]) => [key, list.map(([s, e]) => [day.start + s * SLOT_MS, day.start + e * SLOT_MS])]));
    return {
        day,
        sittings,
        low: Math.min(...counts),
        high: Math.max(...counts),
        count: (ms) => counts[Math.floor((ms - day.start) / SLOT_MS)] ?? 0,
    };
}

/** The sitting of `key` that covers `ms`, if any. */
export function sittingAt(plan, key, ms) {
    return plan.sittings.get(key)?.find(([s, e]) => ms >= s && ms < e) ?? null;
}
