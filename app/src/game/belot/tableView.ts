import type { CardData } from '../../components';
import { chooseCard } from './bot';
import { teamOf, trickPoints, winningPlay, SEATS, type Play, type Seat, type Team } from './rules';
import type { BelotConfig } from './config';
import type { TableView } from './server';
import type { HandScore } from './scoring';

/** A trick taken this hand, as an HTML table lists it. */
export interface TakenTrick {
    trick: Play[];
    winner: Seat;
    team: Team;
    points: number;
}

/**
 * The public table for a view outside the canvas (play.html's Emerald Belot, HTML): what is on the table and
 * everything the view would otherwise have to work out from the rules – who takes the trick on the table,
 * the tricks taken with their points, each seat's team. Built by the game for the local and the online table.
 */
export type BelotTable = Omit<TableView, 'revision' | 'bots' | 'ratings' | 'away' | 'said'> & {
    counts: Record<Seat, number>;
    score: HandScore | null;
    names: Record<Seat, string>;
    /** A short line under a name: the player's rating, or that a bot plays for them (online). */
    notes: Partial<Record<Seat, string>>;
    /** Who takes the full trick on the table, or null. */
    collecting: Seat | null;
    /** The tricks taken this hand, oldest first. */
    taken: TakenTrick[];
    team: Record<Seat, Team>;
    /** The game's rules text, for the view's rules page. */
    rules: string;
    /** Played against people (no new match from the menu). */
    online: boolean;
};

/** The table without the derived parts (what the game reads from its logic or the server). */
export type BelotTableBase = Omit<BelotTable, 'collecting' | 'taken' | 'team' | 'rules' | 'online'>;

/**
 * The server's table as the views show it: names (a plain bot says it is one), a note under each name and how many
 * cards everybody holds.
 */
export function onlineBase(view: TableView, texts: BelotConfig['texts']['online']): BelotTableBase {
    const played = (seat: Seat) => Number(view.trick.some((p) => p.seat === seat));
    const cards = (view.watched ?? view.hand.length) + played('south');
    const bySeat = <T>(read: (seat: Seat) => T) => Object.fromEntries(SEATS.map((seat) => [seat, read(seat)])) as Record<Seat, T>;
    const name = (seat: Seat) => {
        const bot = view.bots[seat];
        return bot ? texts.bot.replace('{name}', bot) : (view.names?.[seat] ?? texts.names[seat]);
    };
    const note = (seat: Seat) => {
        const rating = view.ratings?.[seat];
        return view.away?.includes(seat) ? texts.away : rating === undefined ? '' : String(Math.round(rating));
    };
    return { ...view, score: view.score ?? null, names: bySeat(name), notes: bySeat(note), counts: bySeat((seat) => cards - played(seat)) };
}

const TEAMS = Object.fromEntries(SEATS.map((seat) => [seat, teamOf(seat)])) as Record<Seat, Team>;

/**
 * The next table: `taken` grows by the trick that just left the table (the last one of the hand worth 10 more),
 * and starts again with a new deal. Pure: `previous` is the table shown before.
 */
export function nextTable(previous: BelotTable | null, base: BelotTableBase, extra: { rules: string; online: boolean }): BelotTable {
    const bidding = base.phase === 'bidding' || (base.phase === 'dealing' && !base.contract);
    let taken = bidding || !previous ? [] : previous.taken;
    const gone = previous?.trick.length === 4 && previous.contract && !base.trick.length && !bidding ? previous : null;
    if (gone?.contract) {
        const winner = winningPlay(gone.trick, gone.contract).seat;
        const points = trickPoints(gone.trick.map((p) => p.card), gone.contract) + (taken.length === 7 ? 10 : 0);
        taken = [...taken, { trick: gone.trick, winner, team: TEAMS[winner], points }];
    }
    const collecting = base.trick.length === 4 && base.contract ? winningPlay(base.trick, base.contract).seat : null;
    return { ...base, collecting, taken, team: TEAMS, ...extra };
}

/** The card the bot would play from south's hand on this table, or null when south has nothing to play. */
export function suggestCard(table: BelotTable): CardData | null {
    if (!table.playable.length || !table.contract) return null;
    return chooseCard({ ...table, contract: table.contract, seat: 'south', legal: table.playable });
}
