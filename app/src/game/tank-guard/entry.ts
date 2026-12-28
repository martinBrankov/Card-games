import { defineGame } from '../base/GameEntry';
import { TankGame } from './TankGame';
export const entry = defineGame({
    create: (settings, host) => new TankGame(settings, host),
    sounds(game: TankGame, play) {
        const sounds = { shot: 'wood', boom: 'land', power: 'heal', hurt: 'error', win: 'win', lose: 'lose' } as const;
        game.output.on('effect').subscribe((key) => play(sounds[key]));
    },
});
