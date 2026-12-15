import type { GameSettings } from '../base/GameEntry';
import type { GameHost } from '../base/GameHost';
import { ExpeditionGame } from '../expeditions/ExpeditionGame';

export class StarVoyageGame extends ExpeditionGame {
    constructor(settings: GameSettings, host: GameHost) {
        super('space', settings, host);
    }
}
