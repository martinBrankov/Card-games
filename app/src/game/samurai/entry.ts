import { defineGame } from '../base/GameEntry';
import { SamuraiGame } from './SamuraiGame';
export const entry = defineGame({
    create: (settings, host) => new SamuraiGame(settings, host),
    sounds(game: SamuraiGame, play) {
        game.output.on('spin').subscribe(() => play('deal'));
        game.output.on('win').subscribe(() => play('chip'));
        game.output.on('bonus').subscribe(() => play('win'));
        game.output.on('click').subscribe(() => play('click'));
    },
});
