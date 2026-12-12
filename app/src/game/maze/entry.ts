import { defineGame } from '../base/GameEntry';
import { MazeGame } from './MazeGame';

/** How core starts „Лабиринт“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new MazeGame(settings, host),
    sounds(game: MazeGame, play) {
        game.output.on('step').subscribe(() => play('tick'));
        game.output.on('bump').subscribe(() => play('flip'));
        game.output.on('done').subscribe(() => play('win'));
    },
});
