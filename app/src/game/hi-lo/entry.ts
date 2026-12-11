import { defineGame } from '../base/GameEntry';
import { HiLoGame } from './HiLoGame';

/** How core starts HiLoGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new HiLoGame(settings, host),
    sounds(game: HiLoGame, play) {
        game.output.on('started').subscribe(() => play('deal'));
        game.output.on('guessed').subscribe(({ right }) => play(right ? 'chip' : 'lose'));
        game.output.on('cashed').subscribe(() => play('win'));
        game.output.on('denied').subscribe(() => play('error'));
    },
});
