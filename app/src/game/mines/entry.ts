import { defineGame } from '../base/GameEntry';
import { CasinoMinesGame } from './CasinoMinesGame';

/** How core starts CasinoMinesGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new CasinoMinesGame(settings, host),
    sounds(game: CasinoMinesGame, play) {
        game.output.on('started').subscribe(() => play('deal'));
        game.output.on('safe').subscribe(() => play('chip'));
        game.output.on('exploded').subscribe(() => play('lose'));
        game.output.on('cashed').subscribe(() => play('win'));
        game.output.on('denied').subscribe(() => play('error'));
    },
});
