import { defineGame } from '../base/GameEntry';
import { WheelGame } from './WheelGame';

/** How core starts „Колело на късмета“ and which sounds go with its output. */
export const entry = defineGame({
    create: (settings, host) => new WheelGame(settings, host),
    sounds(game: WheelGame, play) {
        game.output.on('spun').subscribe(() => play('click'));
        game.output.on('tick').subscribe(() => play('tick'));
        game.output.on('paid').subscribe(({ multiplier }) => play(multiplier >= 2 ? 'win' : multiplier > 0 ? 'chip' : 'flip'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('broke').subscribe(() => play('lose'));
    },
});
