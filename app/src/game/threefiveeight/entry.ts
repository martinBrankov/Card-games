import { defineGame } from '../base/GameEntry';
import { ThreeFiveEightGame } from './ThreeFiveEightGame';

/** How core starts ThreeFiveEightGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new ThreeFiveEightGame(settings, host),
    sounds(game: ThreeFiveEightGame, play) {
        game.output.on('cardDealt').subscribe(() => play('deal'));
        game.output.on('cardPlayed').subscribe(() => play('flip'));
        game.output.on('trickTaken').subscribe(() => play('chip'));
        game.output.on('handEnd').subscribe(({ win }) => play(win ? 'win' : 'lose'));
        game.output.on('matchEnd').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
