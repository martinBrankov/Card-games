import { defineGame } from '../base/GameEntry';
import { SprintGame } from './SprintGame';
export const entry = defineGame({
    create: (settings, host) => new SprintGame({ ...settings, lite: host.page.param('lite') === '1' }, host),
    sounds(game: SprintGame, play, ambience) {
        game.output.on('collect').subscribe(() => play('chip'));
        game.output.on('heart').subscribe(() => play('heal'));
        game.output.on('hit').subscribe(() => play('error'));
        game.output.on('jump').subscribe(() => play('jump'));
        game.output.on('slide').subscribe(() => play('dash'));
        game.output.on('land').subscribe(() => play('land'));
        game.output.on('step').subscribe(() => play('gravel'));
        game.output.on('over').subscribe(() => play('lose'));
        game.output.on('running').subscribe({
            next: (running) => ambience(running ? 'wind' : null),
            complete: () => ambience(null),
        });
    },
});
