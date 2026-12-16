import type { GameSound } from '../game';
import { SoundBank } from './SoundBank';

/**
 * Shared Web Audio output for recorded effects and synthesized sounds.
 *
 * ```ts
 * sound.play('deal');
 * sound.muted = true;   // remembered between visits
 * ```
 * Browsers only allow audio after a user gesture; call `unlock()` from a tap
 * (done automatically on the first pointerdown when `autoUnlock()` is used).
 */
/** Animal voices – cartoon voices made of tones and noise (Звуци на животни). */
export type AnimalVoice = 'meow' | 'woof' | 'croak' | 'oink' | 'cheep' | 'roar' | 'moo' | 'baa' | 'quack' | 'neigh' | 'crow';

export type SoundName = 'click' | 'deal' | 'flip' | 'chip' | 'win' | 'lose' | 'error' | 'tick' | 'notify' | 'howl' | AnimalVoice;

/** The effects of the interface (the showcase lists them); the animal voices are apart. */
export const SOUND_NAMES: SoundName[] = ['click', 'deal', 'flip', 'chip', 'win', 'lose', 'error', 'tick', 'notify'];
export const ANIMAL_VOICES: AnimalVoice[] = ['meow', 'woof', 'croak', 'oink', 'cheep', 'roar', 'moo', 'baa', 'quack', 'neigh', 'crow'];

const STORAGE_KEY = 'card-games:muted';

export class Sound {
    private ctx: AudioContext | null = null;
    private master: GainNode | null = null;
    private noiseBuffer: AudioBuffer | null = null;
    private bank: SoundBank | null = null;
    private background: 'wind' | 'rain' | null = null;
    private _muted: boolean;
    private _volume = 0.6;
    /** Silenced for a while by the page (a full-screen ad), without touching the player's choice. */
    private held = false;
    private readonly listeners = new Set<(muted: boolean) => void>();

    constructor() {
        let stored = false;
        try {
            stored = localStorage.getItem(STORAGE_KEY) === '1';
        } catch {
            /* storage unavailable */
        }
        this._muted = stored;
    }

    get muted(): boolean {
        return this._muted;
    }

    set muted(v: boolean) {
        this._muted = v;
        this.refresh();
        try {
            localStorage.setItem(STORAGE_KEY, v ? '1' : '0');
        } catch {
            /* ignore */
        }
        for (const fn of this.listeners) fn(v);
    }

    /** 0…1 */
    get volume(): number {
        return this._volume;
    }

    set volume(v: number) {
        this._volume = Math.max(0, Math.min(1, v));
        this.refresh();
    }

    /** Silence everything for a while (an ad is on screen) and bring it back; `muted` and its stored choice stay. */
    hold(on: boolean): void {
        this.held = on;
        this.refresh();
    }

    onMuteChange(fn: (muted: boolean) => void): () => void {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    }

    /** Create / resume the audio context. Must run inside a user gesture the first time. */
    unlock(): void {
        if (!this.ctx) {
            const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!Ctx) return;
            this.ctx = new Ctx();
            this.master = this.ctx.createGain();
            this.bank = new SoundBank(this.ctx, this.master);
            this.ctx.onstatechange = () => this.refresh();
            this.refresh();
            this.master.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') void this.ctx.resume();
    }

    /** Unlock on the first tap / click anywhere. */
    autoUnlock(): void {
        document.addEventListener('visibilitychange', () => this.refresh());
        const handler = () => {
            this.unlock();
            window.removeEventListener('pointerdown', handler, true);
            window.removeEventListener('keydown', handler, true);
        };
        window.addEventListener('pointerdown', handler, true);
        window.addEventListener('keydown', handler, true);
    }

    /** The active scene owns one loop. Visibility and mute never change the scene's choice. */
    ambience(track: 'wind' | 'rain' | null): void {
        this.background = track;
        this.refresh();
    }

    private refresh(): void {
        if (!this.master || !this.bank) return;
        const silent = this._muted || this.held || document.hidden;
        this.master.gain.value = silent ? 0 : this._volume;
        if (silent) this.bank.silence();
        else if (this.ctx?.state === 'running') this.bank.ambience(this.background);
    }

    play(name: GameSound): void {
        if (this._muted || this.held || document.hidden) return;
        this.unlock();
        if (this.ctx?.state === 'running') this.bank?.play(name, (cue) => this.synthesize(cue));
    }

    private synthesize(name: SoundName): void {
        if (this._muted || this.held) return;
        const ctx = this.ctx;
        if (!ctx || !this.master || ctx.state !== 'running') return;
        const t = ctx.currentTime + 0.005;

        switch (name) {
            case 'click':
                this.tone({ type: 'sine', from: 1100, to: 700, start: t, dur: 0.045, gain: 0.25 });
                break;
            case 'tick':
                this.tone({ type: 'square', from: 1600, start: t, dur: 0.02, gain: 0.08 });
                break;
            case 'deal':
                this.noise({ start: t, dur: 0.09, gain: 0.35, filter: 'bandpass', freq: 2600, q: 0.8 });
                break;
            case 'flip':
                this.noise({ start: t, dur: 0.05, gain: 0.3, filter: 'highpass', freq: 3200, q: 0.7 });
                this.tone({ type: 'triangle', from: 500, to: 300, start: t, dur: 0.04, gain: 0.08 });
                break;
            case 'chip':
                this.tone({ type: 'triangle', from: 2500, start: t, dur: 0.03, gain: 0.2 });
                this.tone({ type: 'triangle', from: 3300, start: t + 0.045, dur: 0.03, gain: 0.16 });
                break;
            case 'howl':
                for (const echo of [0, 0.26]) {
                    this.voice({
                        type: 'triangle',
                        path: [[0, 245], [0.24, 405], [0.66, 438], [1.32, 395], [1.72, 305]],
                        start: t + echo, gain: echo ? 0.08 : 0.32,
                        filter: 'lowpass', freq: 1150, q: 0.9, vibrato: { rate: 4, depth: 5 },
                    });
                }
                break;
            case 'notify':
                this.tone({ type: 'sine', from: 880, start: t, dur: 0.1, gain: 0.22 });
                this.tone({ type: 'sine', from: 1320, start: t + 0.1, dur: 0.14, gain: 0.22 });
                break;
            case 'win':
                [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
                    this.tone({ type: 'triangle', from: f, start: t + i * 0.09, dur: i === 3 ? 0.35 : 0.12, gain: 0.25 }),
                );
                break;
            case 'lose':
                [392, 329.63, 261.63].forEach((f, i) =>
                    this.tone({ type: 'sawtooth', from: f, to: f * 0.97, start: t + i * 0.16, dur: i === 2 ? 0.4 : 0.16, gain: 0.09 }),
                );
                break;
            case 'error':
                this.tone({ type: 'square', from: 190, start: t, dur: 0.09, gain: 0.12 });
                this.tone({ type: 'square', from: 150, start: t + 0.12, dur: 0.14, gain: 0.12 });
                break;
            default:
                this.animal(name, t);
        }
    }

    /** A cartoon animal voice: a pitch path through a filter, with vibrato and noise where the animal needs them. */
    private animal(name: AnimalVoice, t: number): void {
        switch (name) {
            case 'meow':
                this.voice({ type: 'sawtooth', path: [[0, 430], [0.16, 760], [0.5, 380]], start: t, gain: 0.2, filter: 'bandpass', freq: 1300, q: 1.6 });
                break;
            case 'woof':
                for (const at of [0, 0.26]) {
                    this.voice({ type: 'sawtooth', path: [[0, 260], [0.12, 150]], start: t + at, gain: 0.26, filter: 'lowpass', freq: 1100, q: 1 });
                    this.noise({ start: t + at, dur: 0.1, gain: 0.25, filter: 'lowpass', freq: 900, q: 0.7 });
                }
                break;
            case 'croak':
                for (const at of [0, 0.2]) this.voice({ type: 'square', path: [[0, 150], [0.12, 105]], start: t + at, gain: 0.16, filter: 'bandpass', freq: 650, q: 3 });
                break;
            case 'oink':
                for (const at of [0, 0.24]) this.voice({ type: 'sawtooth', path: [[0, 280], [0.16, 170]], start: t + at, gain: 0.22, filter: 'bandpass', freq: 950, q: 5 });
                break;
            case 'cheep':
                for (const at of [0, 0.14, 0.28]) this.voice({ type: 'sine', path: [[0, 2600], [0.08, 3500]], start: t + at, gain: 0.18 });
                break;
            case 'roar':
                this.voice({ type: 'sawtooth', path: [[0, 140], [0.3, 170], [1, 75]], start: t, gain: 0.3, filter: 'lowpass', freq: 650, q: 1.2, vibrato: { rate: 28, depth: 18 } });
                this.noise({ start: t, dur: 0.3, gain: 0.2, filter: 'lowpass', freq: 700, q: 0.8 });
                break;
            case 'moo':
                this.voice({ type: 'sawtooth', path: [[0, 130], [0.35, 165], [1.1, 115]], start: t, gain: 0.3, filter: 'lowpass', freq: 750, q: 2, vibrato: { rate: 5, depth: 4 } });
                break;
            case 'baa':
                this.voice({ type: 'sawtooth', path: [[0, 430], [0.8, 380]], start: t, gain: 0.2, filter: 'bandpass', freq: 1400, q: 1.5, vibrato: { rate: 9, depth: 35 } });
                break;
            case 'quack':
                for (const at of [0, 0.22, 0.44]) this.voice({ type: 'sawtooth', path: [[0, 400], [0.14, 300]], start: t + at, gain: 0.2, filter: 'bandpass', freq: 1150, q: 6 });
                break;
            case 'neigh':
                this.voice({ type: 'sawtooth', path: [[0, 650], [0.25, 1150], [1, 480]], start: t, gain: 0.18, filter: 'bandpass', freq: 1500, q: 1.4, vibrato: { rate: 13, depth: 70 } });
                break;
            case 'crow':
                this.voice({ type: 'sawtooth', path: [[0, 480], [0.14, 700], [0.26, 700], [0.42, 900], [0.55, 820], [1.05, 480]], start: t, gain: 0.2, filter: 'bandpass', freq: 1400, q: 1.6, vibrato: { rate: 7, depth: 10 } });
                break;
        }
    }

    /** A tone that follows a pitch path ([seconds, Hz] points), through a filter, with an optional vibrato. */
    private voice(o: { type: OscillatorType; path: [number, number][]; start: number; gain: number; filter?: BiquadFilterType; freq?: number; q?: number; vibrato?: { rate: number; depth: number } }): void {
        const ctx = this.ctx!;
        const dur = o.path[o.path.length - 1][0];
        const osc = ctx.createOscillator();
        osc.type = o.type;
        osc.frequency.setValueAtTime(o.path[0][1], o.start);
        for (const [at, hz] of o.path.slice(1)) osc.frequency.linearRampToValueAtTime(hz, o.start + at);
        let lfo: OscillatorNode | null = null;
        if (o.vibrato) {
            lfo = ctx.createOscillator();
            const depth = ctx.createGain();
            lfo.frequency.value = o.vibrato.rate;
            depth.gain.value = o.vibrato.depth;
            lfo.connect(depth).connect(osc.frequency);
        }
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, o.start);
        g.gain.exponentialRampToValueAtTime(o.gain, o.start + Math.min(0.03, dur / 4));
        g.gain.setValueAtTime(o.gain, o.start + dur * 0.75);
        g.gain.exponentialRampToValueAtTime(0.0001, o.start + dur);
        let out: AudioNode = osc;
        if (o.filter) {
            const f = ctx.createBiquadFilter();
            f.type = o.filter;
            f.frequency.value = o.freq ?? 1000;
            f.Q.value = o.q ?? 1;
            out = osc.connect(f);
        }
        out.connect(g).connect(this.master!);
        osc.start(o.start);
        osc.stop(o.start + dur + 0.02);
        lfo?.start(o.start);
        lfo?.stop(o.start + dur + 0.02);
    }

    private tone(o: { type: OscillatorType; from: number; to?: number; start: number; dur: number; gain: number }): void {
        const ctx = this.ctx!;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = o.type;
        osc.frequency.setValueAtTime(o.from, o.start);
        if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, o.start + o.dur);
        g.gain.setValueAtTime(0.0001, o.start);
        g.gain.exponentialRampToValueAtTime(o.gain, o.start + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, o.start + o.dur);
        osc.connect(g).connect(this.master!);
        osc.start(o.start);
        osc.stop(o.start + o.dur + 0.02);
    }

    private noise(o: { start: number; dur: number; gain: number; filter: BiquadFilterType; freq: number; q: number }): void {
        const ctx = this.ctx!;
        if (!this.noiseBuffer) {
            const len = Math.floor(ctx.sampleRate * 0.3);
            this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
            const data = this.noiseBuffer.getChannelData(0);
            for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        }
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const f = ctx.createBiquadFilter();
        f.type = o.filter;
        f.frequency.value = o.freq;
        f.Q.value = o.q;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, o.start);
        g.gain.exponentialRampToValueAtTime(o.gain, o.start + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, o.start + o.dur);
        src.connect(f).connect(g).connect(this.master!);
        src.start(o.start);
        src.stop(o.start + o.dur + 0.02);
    }
}
