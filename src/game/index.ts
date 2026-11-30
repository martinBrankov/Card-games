/**
 * Game package – one folder per game.
 * Knows the components package only: a game picks components, never elements,
 * and runs its rules as an XState machine. Core starts games and gives them a GameHost.
 */
export { Game } from './base/Game';
export { GameFactory } from './base/GameFactory';
export { GameLogic } from './base/GameLogic';
export type { GameHost, GameScene, GameAsset, SceneSize, AnyComponent, ComponentClass } from './base/GameHost';
export * from './blackjack';
export * from './santase';
