import { defineGame } from '../base/GameEntry';
import { DotsGame } from './DotsGame';

/** How core starts DotsGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new DotsGame(settings, host),
    sounds(game: DotsGame, play) {
        game.output.on('drawn').subscribe(({ closed }) => play(closed ? 'chip' : 'click'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : result === 'lost' ? 'lose' : 'notify'));
    },
});
