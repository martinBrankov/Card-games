import { defineGame } from '../base/GameEntry';
import { WarGame } from './WarGame';

/** How core starts WarGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new WarGame(settings, host),
    sounds(game: WarGame, play) {
        game.output.on('dealt').subscribe(() => play('deal'));
        game.output.on('revealed').subscribe(() => play('flip'));
        game.output.on('tie').subscribe(() => play('click'));
        game.output.on('collected').subscribe(() => play('chip'));
        game.output.on('gameOver').subscribe(({ winner }) => play(winner === 'you' ? 'win' : 'lose'));
    },
});
