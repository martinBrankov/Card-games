import { defineGame } from '../base/GameEntry';
import { ScratchGame } from './ScratchGame';

/** How core starts „Скратч“ and which sounds go with its output. */
export const entry = defineGame({
    create: (settings, host) => new ScratchGame(settings, host),
    sounds(game: ScratchGame, play) {
        game.output.on('bought').subscribe(() => play('deal'));
        game.output.on('revealed').subscribe(() => play('flip'));
        game.output.on('paid').subscribe(({ win }) => play(win > 0 ? 'win' : 'lose'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('broke').subscribe(() => play('lose'));
    },
});
