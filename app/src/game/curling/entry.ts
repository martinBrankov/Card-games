import { defineGame } from '../base/GameEntry';
import { CurlingGame } from './CurlingGame';

/** How core starts „Кърлинг“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new CurlingGame(settings, host),
    sounds(game: CurlingGame, play) {
        game.output.on('thrown').subscribe(() => play('flip'));
        game.output.on('knock').subscribe(() => play('chip'));
        game.output.on('end').subscribe(({ mine }) => play(mine === true ? 'win' : mine === false ? 'error' : 'notify'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
    },
});
