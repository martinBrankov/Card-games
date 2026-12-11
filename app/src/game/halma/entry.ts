import { defineGame } from '../base/GameEntry';
import { HalmaGame } from './HalmaGame';

/** How core starts „Китайска дама“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new HalmaGame(settings, host),
    sounds(game: HalmaGame, play) {
        game.output.on('moved').subscribe(({ jumps }) => play(jumps > 0 ? 'chip' : 'click'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : result === 'lost' ? 'lose' : 'click'));
    },
});
