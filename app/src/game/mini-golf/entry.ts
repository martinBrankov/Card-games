import { defineGame } from '../base/GameEntry';
import { MiniGolfGame } from './MiniGolfGame';

/** How core starts MiniGolfGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new MiniGolfGame(settings, host),
    sounds(game: MiniGolfGame, play) {
        game.output.on('shot').subscribe(() => play('click'));
        game.output.on('bounce').subscribe(() => play('flip'));
        game.output.on('sunk').subscribe(({ strokes, par }) => play(strokes <= par ? 'win' : 'chip'));
        game.output.on('water').subscribe(() => play('error'));
    },
});
