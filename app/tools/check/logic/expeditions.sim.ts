import { fresh, pause, step } from '../../../src/game/expeditions/moves';
import { missions, neutral, distance, reach, type Mode } from '../../../src/components/expeditions/world';
for (const mode of Object.keys(missions) as Mode[])
    for (const dt of [0.025, 0.08]) {
        const initial = fresh(mode),
            paused = pause(initial);
        if (step(initial, neutral(), dt) !== initial || step(paused, neutral(), dt) !== paused) throw Error(mode + ' idle/pause');
        let s = initial;
        for (let n = 0; n < missions[mode][1] / dt + 2; n++) {
            const d = distance(s, s.items[s.goal]);
            const act = mode === 'city' || mode === 'jeep' || (mode === 'west' && s.carried >= 0) || d < reach(s) + 0.8;
            s = step(s, { ...neutral(), align: n % Math.round(0.65 / dt) === 0, forward: d > reach(s) * 0.7 ? 1 : 0, act }, dt);
            if (s.phase === 'won' || s.phase === 'lost') break;
        }
        console.log(mode, dt, s.phase, s.score, s.time.toFixed(1), Math.floor(s.hp));
        if (s.phase !== 'won' || initial.score !== 0 || initial.items.some((a) => a.done) || pause(s).phase !== 'ready')
            throw Error(mode + ' mission');
        const timeout = step({ ...initial, phase: 'playing', time: missions[mode][1] }, neutral(), dt);
        if (timeout.phase !== 'lost' || pause(timeout).score !== 0) throw Error(mode + ' timeout');
    }
