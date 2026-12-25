import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { SantaseLogic } from './SantaseLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'santase',
    seats: 2,
    names: [['Ботът', 'Бот']],
    logic: () => new SantaseLogic(),
    turns: [{ mine: 'playerMove', theirs: 'botMove' }],
    turn: turner({ seats: 2, words: [['player', 'bot']] }),
    hide: {
        seen: (context, events) => [
            context.hands.player,
            context.trick,
            context.trump,
            context.result && context.hands.bot,
            events.filter((e) => ['cardPlayed', 'trumpTurned', 'trumpExchanged', 'trickTaken'].includes(e.type)),
        ],
    },
});
