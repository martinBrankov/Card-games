import { defineGame } from '../base/GameEntry';
import { SicBoGame } from './SicBoGame';

/** How core starts SicBoGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new SicBoGame(settings, host),
    sounds(game: SicBoGame, play) {
        game.output.on('rolled').subscribe(({ won }) => play(won ? 'win' : 'deal'));
        game.output.on('toggled').subscribe(() => play('chip'));
        game.output.on('denied').subscribe(() => play('error'));
    },
});
