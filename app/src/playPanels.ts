import { GoogleAds, FREQUENCY_MS } from './core/ads/GoogleAds';
import { NativeAds } from './core/ads/NativeAds';
import { HouseBreak } from './core/ads/HouseBreak';
import { mountSideAd } from './core/ads/SideAd';
import type { GameInfo } from './core/game/catalog';
import { NATIVE_APP } from '../../shared/appFiles';
import { TEST_ADS } from '../../shared/nativeAds';
import { houseAds } from '../../shared/houseAds';
import { lobbyUrl, type Player } from './playerAccess';
import { liveLobby, type SavedLobby } from './hiddenGames';
import { loadFeatures } from './featureFlags';
import { gameGuide } from './playScenery';
import { perks } from '../../shared/coins';

/** Both the main player and the software renderers use the same flags and lobby campaigns. */
export function webPanels(flag: boolean, lobby: Promise<SavedLobby | null>) {
    // without internet the app has none: a tap on one would lead nowhere
    const allowed = flag && !(NATIVE_APP && !navigator.onLine);
    const house = allowed ? new HouseBreak(lobby.then((live) => houseAds(live?.houseAds)), lobbyUrl(), FREQUENCY_MS) : undefined;
    const ads = (NATIVE_APP ? NativeAds : GoogleAds).forPage({ allowed, house, testAds: TEST_ADS });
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
        const panels = webPanels(features.ads && !(features.coins && perks(player?.name).noAds), lobby);
        panels.mount(game);
        next = () => panels.ads.next(game.id + '-next', true);
    });
    return () => next();
}
