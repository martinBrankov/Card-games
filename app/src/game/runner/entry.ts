import { defineGame } from '../base/GameEntry';
import { RunnerGame } from './RunnerGame';

/** How core starts „Безкрайно бягане“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new RunnerGame(settings, host),
    sounds(game: RunnerGame, play) {
        game.output.on('jumped').subscribe(() => play('tick'));
        game.output.on('picked').subscribe(() => play('chip'));
        game.output.on('leaf').subscribe(() => play('win'));
        game.output.on('hit').subscribe(() => play('error'));
        game.output.on('over').subscribe(() => play('lose'));
    },
});
