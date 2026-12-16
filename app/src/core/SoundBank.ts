import type { GameSound } from '../game';
import type { SoundName } from './Sound';

type Cue = readonly [file: string, volume: number, fallback: SoundName];
type SynthOnly = Exclude<SoundName, 'click' | 'tick' | 'chip' | 'win' | 'lose' | 'error' | 'notify'>;
const CUES: Record<Exclude<GameSound, SynthOnly | 'wood' | 'gravel'>, Cue> = {
    click: ['click', 0.66, 'click'],
    tick: ['hover', 0.46, 'tick'],
    chip: ['coin', 0.46, 'chip'],
    win: ['level_up', 0.62, 'win'],
    lose: ['game_over', 0.48, 'lose'],
    error: ['error', 0.48, 'error'],
    notify: ['confirm', 0.65, 'notify'],
    open: ['open', 0.64, 'click'],
    back: ['back', 0.58, 'click'],
    checkpoint: ['checkpoint', 0.58, 'notify'],
    gem: ['gem', 0.54, 'chip'],
    crystal: ['crystal', 0.46, 'flip'],
    cast: ['cast', 0.48, 'chip'],
    heal: ['heal', 0.55, 'notify'],
    portal: ['portal', 0.48, 'notify'],
    jump: ['jump', 0.45, 'tick'],
    land: ['land', 0.42, 'flip'],
    dash: ['dash', 0.45, 'deal'],
};

/** Cache one decode per asset, including simultaneous requests. Each play gets its own source. */
export class SoundBank {
    private readonly cache = new Map<string, Promise<AudioBuffer | null>>();
    private readonly steps = { wood: 0, gravel: 0 };
    private readonly last = new Map<GameSound, number>();
    private loop: AudioBufferSourceNode | null = null;
    private background: 'rain' | 'wind' | null = null;
    private generation = 0;

    constructor(private readonly context: AudioContext, private readonly master: GainNode) {}

    private load(file: string): Promise<AudioBuffer | null> {
        let pending = this.cache.get(file);
        if (!pending) {
            pending = fetch('asset-packs/sfx/' + file + '.mp3')
                .then((response) => {
                    if (!response.ok) throw new Error(file);
                    return response.arrayBuffer();
                })
                .then((bytes) => this.context.decodeAudioData(bytes))
                .catch(() => {
                    // A temporary network error should not silence the effect for the whole visit.
                    setTimeout(() => this.cache.delete(file), 15000);
                    return null;
                });
            this.cache.set(file, pending);
        }
        return pending;
    }

    private start(buffer: AudioBuffer, volume: number, loop = false): AudioBufferSourceNode {
        const source = this.context.createBufferSource();
        const gain = this.context.createGain();
        gain.gain.value = volume;
        source.buffer = buffer;
        source.loop = loop;
        source.connect(gain).connect(this.master);
        source.start();
        return source;
    }

    /** Do not stack duplicate results, or replay a backlog of stale taps on a slow connection. */
    play(name: GameSound, fallback: (sound: SoundName) => void): void {
        const now = performance.now();
        const gap = name === 'win' || name === 'lose' ? 1000 : name === 'wood' || name === 'gravel' ? 92 : 40;
        if (now - (this.last.get(name) ?? -Infinity) < gap) return;
        this.last.set(name, now);
        let cue: Cue;
        if (name === 'wood' || name === 'gravel') {
            this.steps[name] = this.steps[name] % 4 + 1;
            cue = [name + '_0' + this.steps[name], 0.29, 'tick'];
        } else if (name in CUES) {
            cue = CUES[name as keyof typeof CUES];
        } else {
            fallback(name as SynthOnly);
            return;
        }
        const [file, volume, synth] = cue;
        const generation = this.generation;
        // On a slow first fetch, give immediate feedback and keep loading for the next action.
        let played = false;
        const deliver = (buffer: AudioBuffer | null) => {
            if (played || generation !== this.generation || this.last.get(name) !== now) return;
            played = true;
            if (buffer) this.start(buffer, volume);
            else fallback(synth);
        };
        const timeout = setTimeout(() => deliver(null), 150);
        void this.load(file).then((buffer) => {
            clearTimeout(timeout);
            deliver(buffer);
        });
    }

    /** A late decode must never restart a loop after pause, mute or teardown. */
    ambience(next: 'wind' | 'rain' | null): void {
        if (this.background === next) return;
        this.background = next;
        this.loop?.stop();
        this.loop = null;
        if (next) void this.load(next).then((buffer) => {
            if (buffer && this.background === next && !this.loop) this.loop = this.start(buffer, 0.34, true);
        });
    }

    silence(): void {
        this.generation++;
        this.last.clear();
        this.ambience(null);
    }
}
