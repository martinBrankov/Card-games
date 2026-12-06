/**
 * The lobby: every game of the app, by kind, as banners that open the game.
 *
 * The games come from the app's catalog (`@app/core/game/catalog`, made from each game's game.json),
 * the kinds, banner shapes and the spotlight from `data/lobby.json`, the pictures from
 * `lobby/banners/` (`__BANNERS__`, written by build.mjs; `lobby-logo.webp` is the lobby's own title). See app/docs/lobby.md.
 */
import { GAMES } from '@app/core/game/catalog';
import configJson from '../data/lobby.json';
import { Backdrop } from './fx/Backdrop';
import { Look } from './fx/look';
import { buildLobby, LOBBY_ART_ID, type LobbyConfig } from './model/lobby';
import { LobbyPage } from './view/LobbyPage';

const config = configJson as LobbyConfig;
const version = new URLSearchParams(location.search).get('v');
const categories = buildLobby(GAMES, config, __BANNERS__);
const root = document.getElementById('lobby');
if (!root) throw new Error('#lobby missing in index.html');

const look = new Look();
look.start();
new Backdrop(look).mount(document.body);
const page = new LobbyPage(root, categories, config, version, __BANNERS__[LOBBY_ART_ID]?.logo ?? null);
page.scenes.mount(document.body);
document.documentElement.classList.add('ready');

/** For checks and screenshots: `lobby.packed()` = the tiles of every kind. */
Object.assign(globalThis, {
    lobby: {
        version: __LOBBY_VERSION__,
        categories,
        page,
        packed: () => Object.fromEntries(page.sections.map((s) => [s.category.id, s.grid.packed])),
    },
});
