import { GoogleAds, FREQUENCY_MS } from './core/ads/GoogleAds';
import { HouseBreak } from './core/ads/HouseBreak';
import { mountSideAd } from './core/ads/SideAd';
import type { GameInfo } from './core/game/catalog';
import { NATIVE_APP } from '../../shared/appFiles';
import { houseAds } from '../../shared/houseAds';
import { lobbyUrl, type Player } from './playerAccess';
import { liveLobby, type SavedLobby } from './hiddenGames';
import { loadFeatures } from './featureFlags';
import { gameGuide } from './playScenery';

/** Both the main player and the software renderers use the same flags and lobby campaigns. */
export function webPanels(allowed: boolean, lobby: Promise<SavedLobby | null>) {
    const house = allowed ? new HouseBreak(lobby.then((live) => houseAds(live?.houseAds)), lobbyUrl(), FREQUENCY_MS) : undefined;
    const ads = GoogleAds.forPage({ allowed, house });
    return {
        ads,
        mount(game: GameInfo) {
            gameGuide(game);
            if (ads.enabled && house) mountSideAd(ads, house);
        },
    };
}

/** Software players run their own loop. Only update the side slot, never pause the loop. */
export function softwarePanels(game: GameInfo, player: Player | null) {
    let next = () => {};
    const lobby = liveLobby();
    void loadFeatures(player, undefined, game.id).then((features) => {
        const panels = webPanels(features.ads && !NATIVE_APP, lobby);
        panels.mount(game);
        next = () => panels.ads.next(game.id + '-next', true);
    });
    return () => next();
}
