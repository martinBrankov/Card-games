import { HINT_MAX, type RoomView } from './engine';
import type { AssociationsContext } from './types';

/** Pure steps of the client: tapping cards, syncing with a new view, what may be confirmed. */

export const createContext = (): AssociationsContext => ({ view: null, picks: [], hints: ['', ''], link: 'open', lostReason: null });

/** Tap a card: a chosen one is released; a new one takes the first free number; with both numbers taken it replaces number 2. */
export function togglePick(picks: string[], key: string): string[] {
    if (picks.includes(key)) return picks.filter((k) => k !== key);
    if (picks.length < 2) return [...picks, key];
    return [picks[0], key];
}

const sameRound = (a: RoomView | null, b: RoomView) => a !== null && a.round === b.round && a.phase === b.phase && a.code === b.code;

/** A new view: the local choice is dropped when the round or phase changed; a confirmed choice always comes from the server. */
export function applyView(context: AssociationsContext, view: RoomView): AssociationsContext {
    const fresh = !sameRound(context.view, view);
    const confirmed = view.mine && (view.phase === 'guess' || view.phase === 'hints') ? view.mine.map(String) : null;
    return {
        ...context,
        view,
        lostReason: null,
        picks: confirmed ?? (fresh ? [] : context.picks),
        hints: fresh ? ['', ''] : context.hints,
    };
}

export const isLeader = (view: RoomView | null): boolean => view?.players.find((p) => p.id === view.you)?.leader === true;

export const hintsValid = (hints: readonly string[]): boolean => hints.every((h) => h.trim().length >= 1 && h.trim().length <= HINT_MAX);

/** Can the main button confirm now? (Leader: two cards and two hints; guesser: two cards, not confirmed yet.) */
export function canConfirm(context: AssociationsContext): boolean {
    const view = context.view;
    if (!view || context.picks.length !== 2) return false;
    if (view.phase === 'hints') return isLeader(view) && view.hints === null && hintsValid(context.hints);
    if (view.phase === 'guess') return !isLeader(view) && view.mine === null;
    return false;
}

/** May the player choose cards now? */
export function canPick(context: AssociationsContext): boolean {
    const view = context.view;
    if (!view) return false;
    if (view.phase === 'hints') return isLeader(view) && view.hints === null;
    if (view.phase === 'guess') return !isLeader(view) && view.mine === null;
    return false;
}
