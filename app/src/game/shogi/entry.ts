import { defineGame } from '../base/GameEntry';
import { ShogiGame } from './ShogiGame';

/** How core starts „Шоги“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new ShogiGame(settings, host),
    sounds(game: ShogiGame, play) {
        game.output.on('moved').subscribe(({ captured, check }) => play(check ? 'error' : captured ? 'chip' : 'click'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : result === 'lost' ? 'lose' : 'click'));
    },
});
