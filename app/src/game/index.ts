/**
 * Game package – one folder per game.
 * Knows the components package only: a game picks components, never elements,
 * and runs its rules as an XState machine. Core starts games and gives them a GameHost.
 */
export { Game } from './base/Game';
export { GameFactory, type GameConfigWithAssets } from './base/GameFactory';
export { GameLogic } from './base/GameLogic';
export { packAsset, cardFaceRole, type GameHost, type GameScene, type AssetPackRequest, type LoadedPack, type SceneSize, type AnyComponent, type ComponentClass } from './base/GameHost';
export { GoldSkin, GOLD, type GoldAvatar, type Slice } from './skins/GoldSkin';
export * from './blackjack';
export * from './black-peter';
export * from './santase';
export * from './belot';
export * from './threefiveeight';
export * from './chess';
export * from './dama';
export * from './ludo';
export * from './morris';
export * from './battleship';
export * from './mahjong';
export * from './tabla';
export * from './poker';
