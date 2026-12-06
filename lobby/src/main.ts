/**
 * The lobby: every game of the app, by kind, as banners that open the game.
 *
 * The games come from the app's catalog (`@app/core/game/catalog`, made from each game's game.json),
 * the kinds and banner shapes from `data/lobby.json`, the pictures from `lobby/banners/`
 * (`__BANNERS__`, written by build.mjs). See lobby/README.md.
 */
import { GAMES } from '@app/core/game/catalog';
import configJson from '../data/lobby.json';
import { buildLobby, type LobbyConfig } from './model/lobby';
import { LobbyPage } from './view/LobbyPage';

const config = configJson as LobbyConfig;
const version = new URLSearchParams(location.search).get('v');
const categories = buildLobby(GAMES, config, __BANNERS__);
const root = document.getElementById('lobby');
if (!root) throw new Error('#lobby missing in index.html');
const page = new LobbyPage(root, categories, config, version);

/** For checks and screenshots: `lobby.packed()` = the tiles of every kind. */
Object.assign(globalThis, {
    lobby: {
        version: __LOBBY_VERSION__,
        categories,
        page,
        packed: () => Object.fromEntries(page.sections.map((s) => [s.category.id, s.grid.packed])),
    },
});
