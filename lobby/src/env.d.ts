/** Game id → its banner pictures (written by lobby/build.mjs from the files in lobby/banners/). */
declare const __BANNERS__: import('./model/banners').BannerManifest;
/** Game id → the blurred previews of its banners (lobby/data/blur.json). */
declare const __BLURS__: import('./model/banners').BlurManifest;
/** The build's version (commit). */
declare const __LOBBY_VERSION__: string;
