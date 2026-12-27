import { defineGame } from '../base/GameEntry';
import { RunnerGame } from './RunnerGame';

/** How core starts „Безкрайно бягане“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new RunnerGame(settings, host),
    sounds(game: RunnerGame, play) {
        game.output.on('jumped').subscribe(() => play('jump'));
        game.output.on('ducked').subscribe(() => play('dash'));
        game.output.on('landed').subscribe(() => play('land'));
        game.output.on('step').subscribe(() => play('gravel'));
        game.output.on('picked').subscribe(() => play('chip'));
        game.output.on('heart').subscribe(() => play('gem'));
        game.output.on('hit').subscribe(() => play('error'));
        game.output.on('over').subscribe(() => play('lose'));
    },
});
