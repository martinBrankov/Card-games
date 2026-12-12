import { defineGame } from '../base/GameEntry';
import { SnakeGame } from './SnakeGame';

/** How core starts „Змия“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new SnakeGame(settings, host),
    sounds(game: SnakeGame, play) {
        game.output.on('ate').subscribe(() => play('chip'));
        game.output.on('gem').subscribe(() => play('notify'));
        game.output.on('crashed').subscribe(() => play('lose'));
    },
});
