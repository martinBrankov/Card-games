import type { VoxelFrame } from '../../components';
import { DEFAULT_CONFIG, type SkyBridgesTexts } from './config';
import { fresh, stars, targets } from './moves';
import { DIG_TIME, type Notice, type State } from './types';

/** How long a notice stays on the screen (the first one longer). */
const NOTICE_SECONDS = 3.2;
const START_SECONDS = 6;

/** `{name}` in a text → the value. */
const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, key: string) => String(values[key] ?? all));

function values(s: State): Record<string, string | number> {
    const seconds = Math.floor(s.time);
    return {
        goal: s.goal,
        crystals: s.crystals,
        missing: Math.max(0, s.goal - s.crystals),
        placed: s.placed,
        time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
    };
}

function notice(s: State, texts: SkyBridgesTexts): string | null {
    if (!s.notice || s.phase !== 'playing') return null;
    const age = s.time - s.noticeAt;
    if (age > (s.notice === 'start' ? START_SECONDS : NOTICE_SECONDS)) return null;
    return fill(texts.notices[s.notice as Notice], values(s));
}

function result(s: State, texts: SkyBridgesTexts) {
    if (s.phase === 'playing') return null;
    const v = values(s);
    return {
        title: s.phase === 'won' ? texts.won : texts.lost,
        lines: [fill(texts.lines.crystals, v), fill(texts.lines.time, v), fill(texts.lines.placed, v)],
        stars: stars(s),
    };
}

/** What `VoxelView` shows of a state: the world, the player, the cells the buttons act on, the HUD in words. */
export function toFrame(s: State, texts: SkyBridgesTexts): VoxelFrame {
    const aimed = s.phase === 'playing' ? targets(s) : { dig: null, place: null };
    const digging = aimed.dig && s.digging && s.digging.x === aimed.dig.x && s.digging.y === aimed.dig.y && s.digging.z === aimed.dig.z;
    const block = aimed.dig ? s.grid[(aimed.dig.y * s.size.d + aimed.dig.z) * s.size.w + aimed.dig.x] : 0;
    return {
        size: s.size,
        grid: s.grid,
        player: { x: s.x, y: s.y, z: s.z, yaw: s.yaw, walk: s.walk, swing: s.swing },
        view: s.view,
        dig: aimed.dig,
        digProgress: digging ? Math.min(1, s.dig / (DIG_TIME[block] ?? 1)) : 0,
        place: aimed.place,
        goal: s.beacon,
        goalLit: s.lit,
        hud: {
            crystals: s.crystals,
            goal: s.goal,
            blocks: s.blocks,
            day: s.time / s.limit,
            notice: notice(s, texts),
            result: result(s, texts),
        },
    };
}

/** The first frame of the islands of `seed` (the design tool's sample). */
export function skyBridgesSample(seed = 3): VoxelFrame {
    return toFrame(fresh(seed), DEFAULT_CONFIG.texts);
}
