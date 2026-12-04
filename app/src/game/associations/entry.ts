import { defineGame } from '../base/GameEntry';
import { AssociationsGame } from './AssociationsGame';
import type { AssociationsConfig } from './config';
import type { AssociationsSession } from './session';

/** How core starts AssociationsGame; `session` and `room` come from the page address (see core's `NetworkSession`). */
export const entry = defineGame({
    create: (settings, host) => new AssociationsGame({ id: settings.id, assetPack: settings.assetPack, ...(settings.extras as Partial<AssociationsConfig> | undefined) }, host),
    sounds(game: AssociationsGame, play) {
        game.output.on('picked').subscribe(() => play('click'));
        game.output.on('confirmed').subscribe(() => play('chip'));
        game.output.on('revealed').subscribe(({ gain }) => play(gain > 0 ? 'win' : 'notify'));
        game.output.on('gameOver').subscribe(() => play('win'));
        game.output.on('failed').subscribe(() => play('error'));
    },
});

export type { AssociationsSession };
