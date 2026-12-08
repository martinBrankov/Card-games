import { defineGame } from '../base/GameEntry';
import { ShapesGame } from './ShapesGame';

/** How core starts ShapesGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new ShapesGame(settings, host),
    sounds(game: ShapesGame, play) {
        game.output.on('grabbed').subscribe(() => play('tick'));
        game.output.on('placed').subscribe(() => play('chip'));
        game.output.on('wrong').subscribe(() => play('flip'));
        game.output.on('done').subscribe(() => play('win'));
    },
});
