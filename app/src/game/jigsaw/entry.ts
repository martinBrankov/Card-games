import { defineGame } from '../base/GameEntry';
import { JigsawGame } from './JigsawGame';

/** How core starts „Пъзел с парчета“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new JigsawGame(settings, host),
    sounds(game: JigsawGame, play) {
        game.output.on('placed').subscribe(() => play('chip'));
        game.output.on('missed').subscribe(() => play('tick'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
