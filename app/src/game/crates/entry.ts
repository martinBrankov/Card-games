import { defineGame } from '../base/GameEntry';
import { CratesGame } from './CratesGame';

/** How core starts „Бутни сандъците“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new CratesGame(settings, host),
    sounds(game: CratesGame, play) {
        game.output.on('moved').subscribe(({ pushed }) => pushed && play('chip'));
        game.output.on('bumped').subscribe(() => play('tick'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
