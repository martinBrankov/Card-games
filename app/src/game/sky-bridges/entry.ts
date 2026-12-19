import { defineGame } from '../base/GameEntry';
import { SkyBridgesGame } from './SkyBridgesGame';
import { LEAVES, LOG, PLANK } from './types';

export const entry = defineGame({
    create: (settings, host) => new SkyBridgesGame(settings, host),
    sounds(game: SkyBridgesGame, play, ambience) {
        game.output.on('playing').subscribe({
            next: (playing) => ambience(playing ? 'wind' : null),
            complete: () => ambience(null),
        });
        game.output.on('dug').subscribe((block) => play(block === LOG || block === PLANK || block === LEAVES ? 'wood' : 'gravel'));
        game.output.on('placed').subscribe(() => play('land'));
        game.output.on('crystal').subscribe(() => play('crystal'));
        game.output.on('fell').subscribe(() => play('error'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
    },
});
