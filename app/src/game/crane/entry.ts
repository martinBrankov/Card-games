import { defineGame } from '../base/GameEntry';
import { CraneGame } from './CraneGame';

/** How core starts CraneGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new CraneGame(settings, host),
    sounds(game: CraneGame, play) {
        game.output.on('dropped').subscribe(() => play('flip'));
        game.output.on('landed').subscribe(({ perfect }) => play(perfect ? 'chip' : 'click'));
        game.output.on('missed').subscribe(() => play('error'));
        game.output.on('over').subscribe(() => play('lose'));
    },
});
