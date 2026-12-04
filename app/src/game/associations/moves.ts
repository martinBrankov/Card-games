import type { View } from './server/protocol';

/** The player's choice on the table before confirming: card for clue 1, card for clue 2. */
export type Pick = [string | null, string | null];

export interface AssociationsContext {
    /** The last view from the server (null = not in a room). */
    view: View | null;
    pick: Pick;
    /** The leader's two clues while typing. */
    clues: [string, string];
    /** Round + phase the pick belongs to (a new one clears it). */
    pickKey: string;
}

export type AssociationsEvent =
    | { type: 'VIEW'; view: View }
    | { type: 'TAP'; card: string }
    | { type: 'CLUE'; index: 0 | 1; text: string }
    | { type: 'CONFIRM' }
    | { type: 'LEFT' };

export type AssociationsEmitted =
    | { type: 'submitClues'; round: number; cards: [string, string]; clues: [string, string] }
    | { type: 'submitGuess'; round: number; cards: [string, string] }
    | { type: 'roundStarted'; round: number }
    | { type: 'revealed'; round: number }
    | { type: 'ended' };

export interface Step {
    context: AssociationsContext;
    events: AssociationsEmitted[];
}

export function createContext(): AssociationsContext {
    return { view: null, pick: [null, null], clues: ['', ''], pickKey: '' };
}

/** You are the round's leader. */
export function isLeader(view: View | null): boolean {
    return Boolean(view && view.leader === view.you);
}

/** You still have to choose (and confirm) in this phase. */
export function mustChoose(view: View | null): boolean {
    if (!view || view.mine) return false;
    if (view.phase === 'clue') return isLeader(view);
    if (view.phase === 'guess') return !isLeader(view);
    return false;
}

/** A new view: a new round / phase clears the choice; announcements for sounds and banners. */
export function applyView(ctx: AssociationsContext, view: View): Step {
    const key = `${view.code}|${view.round}|${view.phase}`;
    const fresh = key !== ctx.pickKey;
    const events: AssociationsEmitted[] = [];
    const before = ctx.view;
    if (fresh && view.phase === 'clue') events.push({ type: 'roundStarted', round: view.round });
    if (fresh && view.phase === 'reveal') events.push({ type: 'revealed', round: view.round });
    if (fresh && view.phase === 'over' && before?.phase !== 'over') events.push({ type: 'ended' });
    // the leader keeps the clues typed while the server answers; everything else starts empty
    const keepClues = !fresh || (before?.round === view.round && view.phase === 'clue');
    return {
        context: {
            view,
            pickKey: key,
            pick: fresh ? [null, null] : ctx.pick,
            clues: keepClues ? ctx.clues : ['', ''],
        },
        events,
    };
}

/**
 * A tap on a card: a chosen card is freed; otherwise it takes the first free number (1, then 2).
 * When both numbers are taken a third card does nothing – free one first.
 */
export function tap(ctx: AssociationsContext, card: string): Step {
    if (!mustChoose(ctx.view) || !ctx.view!.table.includes(card)) return { context: ctx, events: [] };
    const pick: Pick = [...ctx.pick];
    const at = pick.indexOf(card);
    if (at !== -1) pick[at] = null;
    else {
        const free = pick.indexOf(null);
        if (free === -1) return { context: ctx, events: [] };
        pick[free] = card;
    }
    return { context: { ...ctx, pick }, events: [] };
}

export function typeClue(ctx: AssociationsContext, index: 0 | 1, text: string): Step {
    const clues: [string, string] = [...ctx.clues];
    clues[index] = text;
    return { context: { ...ctx, clues }, events: [] };
}

/** Both cards chosen (and, for the leader, both clues written). */
export function canConfirm(ctx: AssociationsContext, clueMax = 60): boolean {
    if (!mustChoose(ctx.view) || ctx.pick[0] === null || ctx.pick[1] === null) return false;
    if (!isLeader(ctx.view)) return true;
    return ctx.clues.every((c) => {
        const n = [...c.trim()].length;
        return n >= 1 && n <= clueMax;
    });
}

/** The request for the server (the server checks it again). */
export function confirm(ctx: AssociationsContext): Step {
    const view = ctx.view!;
    const cards: [string, string] = [ctx.pick[0]!, ctx.pick[1]!];
    const event: AssociationsEmitted = isLeader(view)
        ? { type: 'submitClues', round: view.round, cards, clues: [ctx.clues[0].trim(), ctx.clues[1].trim()] }
        : { type: 'submitGuess', round: view.round, cards };
    return { context: ctx, events: [event] };
}
