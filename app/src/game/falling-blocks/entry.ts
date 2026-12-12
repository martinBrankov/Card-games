import { defineGame } from '../base/GameEntry';
import { FallingBlocksGame } from './FallingBlocksGame';

/** How core starts „Падащи блокчета“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new FallingBlocksGame(settings, host),
    sounds(game: FallingBlocksGame, play) {
        game.output.on('moved').subscribe(() => play('tick'));
        game.output.on('locked').subscribe(() => play('click'));
        game.output.on('cleared').subscribe(() => play('chip'));
        game.output.on('over').subscribe(() => play('lose'));
    },
});
