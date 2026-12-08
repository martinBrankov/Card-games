import { defineGame } from '../base/GameEntry';
import { BridgeBuilderGame } from './BridgeBuilderGame';

/** How core starts BridgeBuilderGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BridgeBuilderGame(settings, host),
    sounds(game: BridgeBuilderGame, play) {
        game.output.on('placed').subscribe(() => play('click'));
        game.output.on('removed').subscribe(() => play('flip'));
        game.output.on('crack').subscribe(() => play('chip'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('failed').subscribe(() => play('lose'));
    },
});
