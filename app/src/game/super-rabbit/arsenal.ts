import type { Run } from './moves';

export function fire(s: Run) {
    const kind = s.weapon;
    if (kind === 'bolt' || !s.ammo[kind]) return;
    s.ammo[kind]--;
    const bomb = kind === 'bomb', lob = kind === 'grenade';
    s.shots.push({ kind, x: s.x + s.facing * 30, h: s.h + (bomb ? 12 : 60), blast: 0,
        vx: s.facing * (bomb ? 0 : lob ? 390 : kind === 'sling' ? 580 : 920),
        vy: lob ? 510 : kind === 'sling' ? 230 : 0, life: bomb ? 1.2 : lob ? 1 : 0.95 });
    s.cool = bomb ? 0.85 : lob ? 0.6 : kind === 'sling' ? 0.31 : 0.2;
}

export function projectiles(s: Run, dt: number) {
    for (const shot of s.shots) {
        shot.life -= dt;
        if (shot.blast) continue;
        const explosive = shot.kind === 'grenade' || shot.kind === 'bomb';
        shot.x += shot.vx * dt;
        if (shot.kind !== 'blaster') shot.vy -= (explosive ? 1450 : 780) * dt;
        const from = shot.h;
        shot.h += shot.vy * dt;
        const floor = s.pads.find(p => Math.abs(shot.x - p.x) <= p.w / 2 && from >= p.h + 12 && shot.h <= p.h + 12)?.h ?? 0;
        if (shot.h <= floor + 12 && shot.kind !== 'blaster') {
            shot.h = floor + 12;
            shot.vx = shot.vy = 0;
            if (shot.kind !== 'bomb') shot.life = 0;
        }
        const distance = (x: number, h: number) => Math.hypot(x - shot.x, h + 45 - shot.h);
        if (explosive && (shot.life <= 0 || (shot.kind === 'grenade' && s.foes.some(f => !f.beaten && distance(f.x, f.h) < 46)))) {
            shot.blast = 185;
            shot.life = 0.26;
        }
        if (explosive && !shot.blast) continue;
        for (const foe of s.foes) {
            if (foe.beaten || distance(foe.x, foe.h) > (shot.blast || 49)) continue;
            foe.beaten = true;
            foe.defeatedAt = s.time;
            s.kills++;
            if (!shot.blast) {
                shot.life = 0;
                break;
            }
        }
    }
    if (s.shots.length) s.shots = s.shots.filter(shot => shot.life > 0);
}
