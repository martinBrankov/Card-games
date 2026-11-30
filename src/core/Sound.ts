/**
 * Small sound effects synthesized with Web Audio – no audio files needed.
 *
 * ```ts
 * sound.play('deal');
 * sound.muted = true;   // remembered between visits
 * ```
 * Browsers only allow audio after a user gesture; call `unlock()` from a tap
 * (done automatically on the first pointerdown when `autoUnlock()` is used).
 */
export type SoundName = 'click' | 'deal' | 'flip' | 'chip' | 'win' | 'lose' | 'error' | 'tick' | 'notify';

export const SOUND_NAMES: SoundName[] = ['click', 'deal', 'flip', 'chip', 'win', 'lose', 'error', 'tick', 'notify'];

const STORAGE_KEY = 'card-games:muted';

export class Sound {
    private ctx: AudioContext | null = null;
    private master: GainNode | null = null;
    private noiseBuffer: AudioBuffer | null = null;
    private _muted: boolean;
    private _volume = 0.6;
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
        if (this.master) this.master.gain.value = this._volume;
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
            this.master.gain.value = this._volume;
            this.master.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') void this.ctx.resume();
    }

    /** Unlock on the first tap / click anywhere. */
    autoUnlock(): void {
        const handler = () => {
            this.unlock();
            window.removeEventListener('pointerdown', handler, true);
            window.removeEventListener('keydown', handler, true);
        };
        window.addEventListener('pointerdown', handler, true);
        window.addEventListener('keydown', handler, true);
    }

    play(name: SoundName): void {
        if (this._muted) return;
        this.unlock();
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
        }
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

/** Shared instance. */
export const sound = new Sound();
