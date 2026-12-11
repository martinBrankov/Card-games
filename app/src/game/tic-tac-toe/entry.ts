import { defineGame } from '../base/GameEntry';
import { TicTacToeGame } from './TicTacToeGame';

/** How core starts „Морски шах“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new TicTacToeGame(settings, host),
    sounds(game: TicTacToeGame, play) {
        game.output.on('played').subscribe(({ mark }) => play(mark === 1 ? 'click' : 'tick'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : result === 'lost' ? 'lose' : 'chip'));
    },
});
