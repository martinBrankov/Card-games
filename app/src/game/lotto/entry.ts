import { defineGame } from '../base/GameEntry';
import { LottoGame } from './LottoGame';

/** How core starts „Лото 6 от 49“ and which sounds go with its output. */
export const entry = defineGame({
    create: (settings, host) => new LottoGame(settings, host),
    sounds(game: LottoGame, play) {
        game.output.on('picked').subscribe(() => play('click'));
        game.output.on('ball').subscribe(({ hit }) => play(hit ? 'chip' : 'tick'));
        game.output.on('paid').subscribe(({ win, bet }) => win > 0 && play(win > bet ? 'win' : 'chip'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('broke').subscribe(() => play('lose'));
    },
});
