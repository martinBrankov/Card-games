import { defineGame } from '../base/GameEntry';
import { BridgeGame } from './BridgeGame';

/** How core starts BridgeGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BridgeGame(settings, host),
    sounds(game: BridgeGame, play) {
        game.output.on('cardDealt').subscribe(() => play('deal'));
        game.output.on('called').subscribe(() => play('click'));
        game.output.on('cardPlayed').subscribe(() => play('flip'));
        game.output.on('trickTaken').subscribe(() => play('chip'));
        game.output.on('handEnd').subscribe(({ win, score }) => {
            if (score.contract) play(win ? 'win' : 'lose'); // all passed: nobody won
        });
    },
});
