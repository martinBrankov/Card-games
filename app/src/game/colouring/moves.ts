/**
 * „Оцветяване“ as pure steps: pick a paint, paint an area (a picture with every area coloured – or, like a sample,
 * every area in the sample's colour – is done), take a paint back, go on to the next picture of the age's deck.
 */
import { LEVELS, PALETTE, PICTURES, nextRandom, starsFor } from './rules';
import type { ColouringContext, ColouringEmitted } from './types';

export interface Step {
    context: ColouringContext;
    events: ColouringEmitted[];
}

export interface ColouringInput {
    level?: string;
    seed?: number;
}

const levelOf = (level: string | undefined) => (level && LEVELS[level] ? level : 'easy');
const same = (context: ColouringContext): Step => ({ context, events: [] });

/** The age's pictures in a seeded order. */
function shuffled(level: string, seed: number): { deck: number[]; seed: number } {
    const deck = LEVELS[level].pictures.slice();
    let s = seed;
    for (let i = deck.length - 1; i > 0; i--) {
        const r = nextRandom(s);
        s = r.seed;
        const j = Math.floor(r.value * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return { deck, seed: s };
}

const started = (c: ColouringContext): ColouringEmitted => ({ type: 'started', level: c.level, picture: c.picture, sample: LEVELS[c.level].sample });

/** A picture of the deck, clean. */
function atPicture(c: ColouringContext, at: number): ColouringContext {
    const picture = c.deck[at % c.deck.length];
    return { ...c, at, picture, colours: PICTURES[picture].areas.map(() => null), mistakes: 0, history: [], done: false };
}

export function createContext(input: ColouringInput = {}, wins = 0): ColouringContext {
    const level = levelOf(input.level);
    const { deck, seed } = shuffled(level, Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)));
    return atPicture({ level, deck, at: 0, picture: deck[0], colours: [], selected: 0, mistakes: 0, history: [], wins, seed, done: false }, 0);
}

/** A new deck of a level (the stars of this visit stay when the level stays). */
export function newGame(ctx: ColouringContext | null, level: string, seed?: number): Step {
    const context = createContext({ level, seed: seed ?? ctx?.seed }, ctx && ctx.level === levelOf(level) ? ctx.wins : 0);
    return { context, events: [started(context)] };
}

/** The next picture (after a finished one, or skipping the one on the table). */
export function next(ctx: ColouringContext): Step {
    const context = atPicture({ ...ctx, selected: ctx.selected }, ctx.at + 1);
    return { context, events: [started(context)] };
}

export function pick(ctx: ColouringContext, colour: number): Step {
    if (colour < 0 || colour >= PALETTE.length || colour === ctx.selected) return same(ctx);
    return { context: { ...ctx, selected: colour }, events: [{ type: 'picked', colour }] };
}

export function paint(ctx: ColouringContext, area: number): Step {
    const areas = PICTURES[ctx.picture].areas;
    if (ctx.done || area < 0 || area >= areas.length || ctx.colours[area] === ctx.selected) return same(ctx);
    const sample = LEVELS[ctx.level].sample;
    const wrong = sample && areas[area].colour !== ctx.selected;
    const colours = ctx.colours.slice();
    colours[area] = ctx.selected;
    const c: ColouringContext = { ...ctx, colours, mistakes: ctx.mistakes + (wrong ? 1 : 0), history: [...ctx.history, { area, before: ctx.colours[area] }] };
    const events: ColouringEmitted[] = [{ type: 'painted', area, colour: ctx.selected, wrong }];
    const finished = sample ? colours.every((col, k) => col === areas[k].colour) : colours.every((col) => col !== null);
    if (!finished) return { context: c, events };
    events.push({ type: 'done', stars: starsFor(sample, c.mistakes) });
    return { context: { ...c, wins: c.wins + 1, done: true }, events };
}

/** Takes the last paint back. */
export function undo(ctx: ColouringContext): Step {
    const last = ctx.history[ctx.history.length - 1];
    if (ctx.done || !last) return same(ctx);
    const colours = ctx.colours.slice();
    colours[last.area] = last.before;
    return { context: { ...ctx, colours, history: ctx.history.slice(0, -1) }, events: [{ type: 'painted', area: last.area, colour: last.before, wrong: false }] };
}
