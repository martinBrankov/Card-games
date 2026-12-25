import { defineGame } from '../base/GameEntry';
import { RabbitGame } from './RabbitGame';

export const entry = defineGame({
    create: (settings, host) => new RabbitGame(settings, host),
    sounds(game: RabbitGame, play) {
        game.output.on('jump').subscribe(() => play('jump'));
        game.output.on('swing').subscribe(() => play('dash'));
        game.output.on('carrot').subscribe(() => play('chip'));
        game.output.on('gem').subscribe(() => play('gem'));
        game.output.on('heal').subscribe(() => play('heal'));
        game.output.on('beat').subscribe(() => play('land'));
        game.output.on('hurt').subscribe(() => play('error'));
        game.output.on('win').subscribe(() => play('win'));
        game.output.on('lose').subscribe(() => play('lose'));
    },
});
