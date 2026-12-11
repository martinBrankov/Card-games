import { defineGame } from '../base/GameEntry';
import { SvaraGame } from './SvaraGame';

/** How core starts SvaraGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new SvaraGame(settings, host),
    sounds(game: SvaraGame, play) {
        game.output.on('handStarted').subscribe(() => play('deal'));
        game.output.on('chipsBet').subscribe(() => play('chip'));
        game.output.on('svara').subscribe(() => play('notify'));
        game.output.on('handEnd').subscribe(({ win }) => play(win ? 'win' : 'lose'));
        game.output.on('gameOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
