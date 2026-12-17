import type { Container, Texture } from 'pixi.js';
import type { AssetResolver, SignalBus, Theme } from '../../elements';
import { Token } from './Token';
import type { Stage } from '../Stage';
import type { NetworkClient } from '../net/NetworkClient';
import type { Sound } from '../Sound';
import type { KeyboardService } from '../services/KeyboardService';
import type { ToastService } from '../services/ToastService';
import type { ModalService } from '../services/ModalService';

/** Colors & fonts for every element. */
export const THEME = new Token<Theme>('theme');
export const DIALOG_CREST = new Token<Texture>('dialogCrest');
/** Resolves asset aliases / URLs to textures. */
export const ASSETS = new Token<AssetResolver>('assets');
/** Layer above everything (keyboard, popups, dropdown lists). */
export const OVERLAY = new Token<Container>('overlay');
/** The whole screen (top-level stage) – for "tap anywhere" detection. */
export const SCREEN = new Token<Container>('screen');
/** The shared signal bus; everything created with an `id` is connected to it. */
export const APP_BUS = new Token<SignalBus>('appBus');

export const STAGE = new Token<Stage>('stage');
export const NETWORK = new Token<NetworkClient>('network');
export const SOUND = new Token<Sound>('sound');
export const KEYBOARD = new Token<KeyboardService>('keyboard');
export const TOASTS = new Token<ToastService>('toasts');
export const MODALS = new Token<ModalService>('modals');
