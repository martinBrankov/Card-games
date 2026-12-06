import { defineGame } from '../base/GameEntry';
import { GomokuGame } from './GomokuGame';

/** How core starts GomokuGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new GomokuGame(settings, host),
    sounds(game: GomokuGame, play) {
        game.output.on('played').subscribe(() => play('click'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : result === 'lost' ? 'lose' : 'notify'));
    },
});
