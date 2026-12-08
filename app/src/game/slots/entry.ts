import { defineGame } from '../base/GameEntry';
import { SlotsGame } from './SlotsGame';

/** How core starts „Слот“ and which sounds go with its output. */
export const entry = defineGame({
    create: (settings, host) => new SlotsGame(settings, host),
    sounds(game: SlotsGame, play) {
        game.output.on('spun').subscribe(() => play('deal'));
        game.output.on('reelStopped').subscribe(() => play('tick'));
        game.output.on('paid').subscribe(({ win, bet }) => win > 0 && play(win >= bet * 5 ? 'win' : 'chip'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('broke').subscribe(() => play('lose'));
    },
});
