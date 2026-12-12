import { defineGame } from '../base/GameEntry';
import { SpaceShooterGame } from './SpaceShooterGame';

/** How core starts „Космически стрелец“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new SpaceShooterGame(settings, host),
    sounds(game: SpaceShooterGame, play) {
        game.output.on('wave').subscribe(() => play('notify'));
        game.output.on('killed').subscribe(() => play('click'));
        game.output.on('warden').subscribe(() => play('win'));
        game.output.on('hit').subscribe(() => play('error'));
        game.output.on('picked').subscribe(() => play('chip'));
        game.output.on('over').subscribe(() => play('lose'));
    },
});
