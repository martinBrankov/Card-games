import { defineGame } from '../base/GameEntry';
import { WordBoardGame } from './WordBoardGame';

/** How core starts „Думи на дъска“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new WordBoardGame(settings, host),
    sounds(game: WordBoardGame, play) {
        game.output.on('placed').subscribe(() => play('click'));
        game.output.on('played').subscribe(({ side }) => play(side === 'player' ? 'chip' : 'deal'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : result === 'lost' ? 'lose' : 'click'));
    },
});
