import { defineGame } from '../base/GameEntry';
import { CaribbeanGame } from './CaribbeanGame';

/** How core starts CaribbeanGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new CaribbeanGame(settings, host),
    sounds(game: CaribbeanGame, play) {
        game.output.on('dealt').subscribe(() => play('deal'));
        game.output.on('settled').subscribe(({ win }) => play(win ? 'win' : 'flip'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('broke').subscribe(() => play('lose'));
    },
});
