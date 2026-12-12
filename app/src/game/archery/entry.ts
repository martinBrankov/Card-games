import { defineGame } from '../base/GameEntry';
import { ArcheryGame } from './ArcheryGame';

/** How core starts „Стрелба с лък“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new ArcheryGame(settings, host),
    sounds(game: ArcheryGame, play) {
        game.output.on('hit').subscribe((score) => play(score >= 9 ? 'chip' : score > 0 ? 'click' : 'tick'));
        game.output.on('over').subscribe(() => play('win'));
    },
});
