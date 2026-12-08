import { defineGame } from '../base/GameEntry';
import { BingoGame } from './BingoGame';

/** How core starts „Бинго“ and which sounds go with its output. */
export const entry = defineGame({
    create: (settings, host) => new BingoGame(settings, host),
    sounds(game: BingoGame, play) {
        game.output.on('ball').subscribe(({ marked }) => play(marked ? 'chip' : 'tick'));
        game.output.on('paid').subscribe(({ win, stake }) => play(win > stake ? 'win' : win > 0 ? 'chip' : 'lose'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('broke').subscribe(() => play('lose'));
    },
});
