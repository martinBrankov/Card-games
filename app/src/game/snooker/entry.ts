import { defineGame } from '../base/GameEntry';
import { SnookerGame } from './SnookerGame';

/** How core starts SnookerGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new SnookerGame(settings, host),
    sounds(game: SnookerGame, play) {
        game.output.on('clack').subscribe(() => play('click'));
        game.output.on('potted').subscribe(() => play('chip'));
        game.output.on('foul').subscribe(() => play('error'));
        game.output.on('over').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
