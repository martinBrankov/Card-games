import { defineGame } from '../base/GameEntry';
import { BelotGame } from './BelotGame';

/** How core starts BelotGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BelotGame(settings, host),
    sounds(game: BelotGame, play) {
        game.output.on('cardDealt').subscribe(() => play('deal'));
        game.output.on('called').subscribe(() => play('click'));
        game.output.on('cardPlayed').subscribe(() => play('flip'));
        game.output.on('trickTaken').subscribe(() => play('chip'));
        game.output.on('handEnd').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
