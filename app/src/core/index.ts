/**
 * Core package – the top level. Knows elements, components and services,
 * builds them with the Injector and wires them together with signals.
 */
export { App, type AppOptions } from './App';
export { Injector, Token, type CreateHook } from './di/Injector';
export * from './di/tokens';
export { Stage, type StageOptions } from './Stage';
export { NetworkClient, RequestError, type NetworkOptions, type NetworkEvents } from './net/NetworkClient';
export * from './net/protocol';
export { GameNetworkClient } from './net/GameNetworkClient';
export { ANIMAL_VOICES, Sound, SOUND_NAMES, type AnimalVoice, type SoundName } from './Sound';
export { UpdateChecker } from './UpdateChecker';
export * from './services';
