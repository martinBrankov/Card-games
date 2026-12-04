import { defineGame } from '../base/GameEntry';
import { SantaseGame } from './SantaseGame';

/** How core starts SantaseGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new SantaseGame(settings, host),
    sounds(game: SantaseGame, play) {
        game.output.on('cardDealt').subscribe(() => play('deal'));
        game.output.on('cardPlayed').subscribe(() => play('flip'));
        game.output.on('trickTaken').subscribe(() => play('chip'));
        game.output.on('marriage').subscribe(() => play('notify'));
        game.output.on('handEnd').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
