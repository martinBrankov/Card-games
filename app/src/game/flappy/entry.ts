import { defineGame } from '../base/GameEntry';
import { FlappyGame } from './FlappyGame';

/** How core starts „Летящо птиче“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new FlappyGame(settings, host),
    sounds(game: FlappyGame, play) {
        game.output.on('flap').subscribe(() => play('tick'));
        game.output.on('passed').subscribe(() => play('click'));
        game.output.on('coin').subscribe(() => play('chip'));
        game.output.on('crashed').subscribe(() => play('lose'));
    },
});
