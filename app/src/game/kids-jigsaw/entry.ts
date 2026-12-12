import { defineGame } from '../base/GameEntry';
import { KidsJigsawGame } from './KidsJigsawGame';

/** How core starts „Пъзел от 4–9 парчета“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new KidsJigsawGame(settings, host),
    sounds(game: KidsJigsawGame, play) {
        game.output.on('placed').subscribe(() => play('chip'));
        game.output.on('missed').subscribe(() => play('flip'));
        game.output.on('done').subscribe(() => play('win'));
    },
});
