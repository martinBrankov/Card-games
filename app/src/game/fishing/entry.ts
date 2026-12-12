import { defineGame } from '../base/GameEntry';
import { FishingGame } from './FishingGame';

/** How core starts „Риболов“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new FishingGame(settings, host),
    sounds(game: FishingGame, play) {
        game.output.on('cast').subscribe(() => play('flip'));
        game.output.on('bite').subscribe(() => play('notify'));
        game.output.on('hooked').subscribe(() => play('click'));
        game.output.on('caught').subscribe((points) => play(points > 0 ? 'win' : 'tick'));
        game.output.on('lost').subscribe(() => play('error'));
        game.output.on('over').subscribe(() => play('chip'));
    },
});
