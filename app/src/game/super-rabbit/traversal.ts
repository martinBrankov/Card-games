import type { Run } from './moves';

export function entrance(s: Run) {
    if (s.room >= 0 || s.standing === null || s.passage) return -1;
    return s.doors.findIndex((x, i) => Math.abs(x - s.x) <= 57 && s.standing === s.doorHeights[i]
        && (i !== 4 || s.scuba) && (i === 5 ? !s.scuba : !s.relics.includes(i)));
}

/** A jump beside a ladder or a hanging grip takes hold. Jump again to push off. */
export function grip(s: Run): Run | undefined {
    if (s.swing || s.climbing) {
        const vx = s.swing ? 235 * Math.cos(s.swing.angle) * s.swing.speed : s.held.dir * 300;
        return { ...s, swing: undefined, climbing: false, standing: null, vx, vy: 785,
            boost: 0.32, jumps: s.jumps + 1, airJump: false, grace: 0, jumpWish: 0 };
    }
    const z = s.zones.find(zone => Math.abs(zone.x - s.x) < 60 && (
        (zone.kind === 'ladder' && s.h < zone.h - 10) ||
        (zone.kind === 'vine' && Math.abs(zone.h - 235 - s.h - 95) < 96)));
    if (!z || s.charge[z.kind === 'vine' ? 'swing' : 'climb'] < 0) return;
    return { ...s, x: z.x, airJump: false, swimming: false, gliding: false, crouching: false, climbing: z.kind === 'ladder', standing: null, vx: 0, vy: 0, jumpWish: 0,
        swing: z.kind === 'vine' ? { pivot: z.x, angle: 0, speed: s.facing * 1.95 } : undefined };
}

export function attached(s: Run, dt: number) {
    if (s.swing) {
        const { pivot, angle, speed } = s.swing;
        const z = s.zones.find(zone => zone.x === pivot)!;
        const v = speed + (s.held.dir * 3 - Math.sin(angle) * 7.5 - speed * 0.16) * dt;
        const a = angle + v * dt;
        s.swing = { pivot, speed: Math.abs(a) > 1.25 ? -v * 0.65 : v, angle: Math.max(-1.25, Math.min(1.25, a)) };
        s.x = pivot + Math.sin(s.swing.angle) * 235;
        s.h = z.h - Math.cos(s.swing.angle) * 235 - 95;
        s.facing = Math.sign(v) || s.facing;
        return true;
    }
    if (!s.climbing) return false;
    const top = s.zones.find(z => z.kind === 'ladder' && z.x === s.x)!.h;
    s.h += (s.held.down ? -210 : 210) * dt;
    if (s.h >= top || s.h <= 0) {
        s.h = s.standing = s.h <= 0 ? 0 : top;
        s.climbing = false;
        s.airJump = false;
    }
    return true;
}

export function swim(s: Run, dt: number) {
    const pool = s.zones.find(z => z.kind === 'lake' && Math.abs(z.x - s.x) < (s.h < -225 ? 510 : z.radius));
    const entering = !s.swimming;
    s.swimming = false;
    if (pool?.kind !== 'lake' || s.h > 0 || s.vy > 0) return false;
    const dx = s.x - pool.x;
    const shore = pool.radius - Math.abs(dx);
    s.gliding = s.airJump = false;
    s.vy = 0;
    // The dry shelf is accessible only at the bottom of the shaft.
    if (s.h <= pool.floor && dx > 133) {
        s.h = s.standing = pool.floor;
        return true;
    }
    if (s.h > -225 && shore < 36) {
        s.h = s.standing = -94 * Math.max(0, shore / 36);
        return true;
    }
    s.swimming = true;
    s.standing = null;
    const depth = Math.abs(dx) <= 120 || s.h <= pool.floor ? pool.floor - 94 : -204;
    if ((entering && s.h > -225) || !s.scuba) s.h = -94;
    else if (s.h <= pool.floor && (dx > 119 || s.held.dir > 0)) s.h = pool.floor - 94;
    else s.h = Math.max(depth, Math.min(-94, s.h + (s.held.down && s.charge.dive > 0 ? -218 : 208) * dt));
    return true;
}
