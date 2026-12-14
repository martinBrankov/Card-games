import { defineGame } from '../base/GameEntry';
import { WildGame } from './WildGame';

export const entry = defineGame({
    create: (settings, host) => new WildGame(settings, host),
    sounds(game: WildGame, play) {
        game.output.on('hunt').subscribe(() => play('chip'));
        game.output.on('howl').subscribe(() => play('howl'));
        game.output.on('win').subscribe(() => play('win'));
    },
});
