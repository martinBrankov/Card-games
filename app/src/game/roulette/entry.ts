import { defineGame } from '../base/GameEntry';
import { RouletteGame } from './RouletteGame';

/** How core starts „Рулетка“ and which sounds go with its output. */
export const entry = defineGame({
    create: (settings, host) => new RouletteGame(settings, host),
    sounds(game: RouletteGame, play) {
        game.output.on('placed').subscribe(() => play('chip'));
        game.output.on('spun').subscribe(() => play('deal'));
        game.output.on('paid').subscribe(({ win, stake }) => play(win > stake ? 'win' : win > 0 ? 'chip' : 'flip'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('broke').subscribe(() => play('lose'));
    },
});
