import { defineGame } from '../base/GameEntry';
import { MancalaGame } from './MancalaGame';

/** How core starts MancalaGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new MancalaGame(settings, host),
    sounds(game: MancalaGame, play) {
        game.output.on('sowed').subscribe(({ captured, extra }) => play(captured ? 'chip' : extra ? 'notify' : 'deal'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : result === 'lost' ? 'lose' : 'notify'));
    },
});
