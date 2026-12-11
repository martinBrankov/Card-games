import { defineGame } from '../base/GameEntry';
import { KlondikeGame } from './KlondikeGame';

/** How core starts KlondikeGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new KlondikeGame(settings, host),
    sounds(game: KlondikeGame, play) {
        game.output.on('drawn').subscribe(() => play('flip'));
        game.output.on('moved').subscribe(() => play('deal'));
        game.output.on('founded').subscribe(() => play('chip'));
        game.output.on('refused').subscribe(() => play('error'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
