import { defineGame } from '../base/GameEntry';
import { ArrowCubeGame } from './ArrowCubeGame';

export const entry = defineGame({
    create: (settings, host) => new ArrowCubeGame(settings, host),
    sounds(game: ArrowCubeGame, play) {
        game.output.on('removed').subscribe(() => play('chip'));
        game.output.on('blocked').subscribe(() => play('error'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
