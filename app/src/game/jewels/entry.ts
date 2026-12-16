import { defineGame } from '../base/GameEntry';
import { JewelsGame } from './JewelsGame';

/** How core starts JewelsGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new JewelsGame(settings, host),
    sounds(game: JewelsGame, play) {
        game.output.on('swapped').subscribe(({ chains }) => play(chains > 1 ? 'gem' : 'crystal'));
        game.output.on('rejected').subscribe(() => play('error'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
    },
});
