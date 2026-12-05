// The shared tower-defense logic (used by every tower-defense game, e.g. „Лавровият проход“) …
export { TowerDefenseLogic } from './TowerDefenseLogic';
export { routeLength, pointAt, enemyPoint, chooseTarget, canStartWave, mayBuildNow, buildProblem, type Step as TowerDefenseStep } from './rules';
export type { Point, TowerSpec, EnemySpec, WaveSpec, TowerDefenseRules, Tower, Enemy, WaveState, TowerDefenseContext, TowerDefenseEmitted, TowerDefenseEvent, TowerDefensePhase, TowerDefenseInput, DeniedReason } from './types';
// … and the game of this folder, „Пазители на Лунната порта“ (id `tower-defense`).
export { MoonGateGame, type MoonGateCommands, type MoonGateOutput } from './MoonGateGame';
export { MoonGateFactory, type MoonGateComponents } from './MoonGateFactory';
export { DEFAULT_MOON_GATE_CONFIG, MOON_RULES, MOON_MAP, MOON_TOWERS, mixWave, type MoonGateConfig } from './config';
