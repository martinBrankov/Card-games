import { defineGame } from '../base/GameEntry';
import { BasketballGame } from './BasketballGame';

/** How core starts „Баскетбол“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BasketballGame(settings, host),
    sounds(game: BasketballGame, play) {
        game.output.on('thrown').subscribe(() => play('flip'));
        game.output.on('rim').subscribe(() => play('tick'));
        game.output.on('scored').subscribe(({ fire }) => play(fire ? 'win' : 'chip'));
        game.output.on('missed').subscribe(() => play('click'));
        game.output.on('over').subscribe(() => play('notify'));
    },
});
