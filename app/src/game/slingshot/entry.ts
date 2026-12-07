import { defineGame } from '../base/GameEntry';
import { SlingshotGame } from './SlingshotGame';

/** How core starts SlingshotGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new SlingshotGame(settings, host),
    sounds(game: SlingshotGame, play) {
        game.output.on('shot').subscribe(() => play('flip'));
        game.output.on('smash').subscribe(({ what }) => play(what === 'jar' ? 'chip' : 'click'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('failed').subscribe(() => play('lose'));
    },
});
