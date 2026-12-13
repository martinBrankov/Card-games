import { defineGame } from '../base/GameEntry';
import { SprintGame } from './SprintGame';
export const entry = defineGame({
    create: (settings, host) => new SprintGame({ ...settings, lite: new URLSearchParams(globalThis.location?.search).get('lite') === '1' }, host),
    sounds(game: SprintGame, play) {
        game.output.on('collect').subscribe(() => play('chip'));
        game.output.on('hit').subscribe(() => play('error'));
        game.output.on('jump').subscribe(() => play('tick'));
    },
});
