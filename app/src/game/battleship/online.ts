import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { BattleshipLogic } from './BattleshipLogic';
import { randomFleet, sunkShips, type Placement } from './rules';

/** The other fleet as this player knows it: the sunk ships (all of them at the end), the others nowhere on the board. */
function known(context: any): Placement[] {
    const ships = context.botShips as Placement[];
    if (ships.includes(null!)) return []; // not placed yet
    if (context.winner) return ships;
    const sunk = new Set(sunkShips(ships, context.shotsAtBot));
    return ships.map((ship, i) => (sunk.has(i) ? ship : { ...ship, row: -50, col: -50 }));
}

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'battleship',
    seats: 2,
    names: ['Георги'],
    logic: () => new BattleshipLogic(),
    turns: [{ mine: 'playerTurn', theirs: 'botTurn' }],
    turn: turner({ seats: 2, words: [['player', 'bot'], ['placements', 'botShips'], ['shotsAtPlayer', 'shotsAtBot']] }),
    solo: {
        tag: 'placing',
        ready: 'START',
        setup: true,
        merge: (context, parts) => ({
            context: { ...context, placements: parts[0]?.context.placements ?? randomFleet(context.random), botShips: parts[1]?.context.placements ?? randomFleet(context.random) },
            event: { type: 'START' },
        }),
    },
    view: (view) => ({ ...view, context: { ...view.context, incoming: null, target: view.state === 'playerTurn' ? view.context.target : null, botShips: known(view.context) } }),
    // a shot of the other side first flies, then hits
    before(view) {
        const shot = (view.events as any[]).find((e) => e.type === 'shot' && e.by === 'bot');
        if (!shot) return null;
        const shots = [...(view.context.shotsAtPlayer as unknown[])];
        shots[shot.cell] = null;
        return { state: 'incoming', context: { ...view.context, winner: null, shotsAtPlayer: shots, incoming: shot.cell }, events: [], turn: 1, until: 'BOT_IMPACT' };
    },
});
