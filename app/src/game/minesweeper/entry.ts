import { defineGame } from '../base/GameEntry';
import { MinesGame } from './MinesGame';

/** How core starts MinesGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new MinesGame(settings, host),
    sounds(game: MinesGame, play) {
        game.output.on('revealed').subscribe(({ cells }) => play(cells > 1 ? 'deal' : 'click'));
        game.output.on('flagged').subscribe(() => play('flip'));
        game.output.on('exploded').subscribe(() => play('lose'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
