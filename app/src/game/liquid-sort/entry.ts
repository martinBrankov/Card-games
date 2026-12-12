import { defineGame } from '../base/GameEntry';
import { LiquidSortGame } from './LiquidSortGame';

/** How core starts „Сортирай течностите“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new LiquidSortGame(settings, host),
    sounds(game: LiquidSortGame, play) {
        game.output.on('picked').subscribe(() => play('tick'));
        game.output.on('poured').subscribe(() => play('chip'));
        game.output.on('filled').subscribe(() => play('deal'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
