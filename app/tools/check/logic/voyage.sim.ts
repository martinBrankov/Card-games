import { embark, sail, VoyageLogic } from '../../../src/game/battleship/voyage';
import { distance, neutral } from '../../../src/components/expeditions/world';
import { beaches, dockingRange, islands, voyageLimit } from '../../../src/components/expeditions/voyage';

for (const dt of [0.016, 0.08, 0.1]) {
    const initial = embark();
    if (sail(initial, neutral(), dt) !== initial) throw Error('idle timer');
    let s = initial;
    for (let i = 0; i < beaches.length; i++) {
        s = sail(s, { ...neutral(), align: true }, dt);
        while (s.auto && s.phase === 'playing') {
            s = sail(s, neutral(), dt);
            for (const [x, z, r] of islands) if (Math.hypot(s.x - x, s.z - z) < r + 1.51) throw Error('grounded');
        }
        if (distance(s, s.items[i]) > dockingRange) throw Error('missed beach ' + i);
        s = sail(s, { ...neutral(), act: true }, dt);
        if (!s.items[i].done || s.score !== i + 1) throw Error('anchor');
    }
    if (s.phase !== 'won' || initial.items.some(item => item.done)) throw Error('outcome or mutation');
    let manual = sail(initial, { ...neutral(), forward: 1 }, dt);
    if (manual.z >= 0) throw Error('manual sailing');
    manual = sail(manual, { ...neutral(), act: true }, dt);
    if (!manual.anchored || manual.score || manual.speed) throw Error('open-water anchor');
    if (sail({ ...manual, time: voyageLimit }, neutral(), dt).phase !== 'lost') throw Error('timeout');
}
const logic = new VoyageLogic();
logic.start(undefined);
logic.send({ type: 'pause' });
logic.send({ type: 'frame', keys: { ...neutral(), forward: 1 }, dt: 0.08 });
if (logic.snapshot?.context.time) throw Error('pause');
logic.send({ type: 'restart' });
if (logic.snapshot?.context.phase !== 'ready') throw Error('restart');
logic.destroy();
console.log('✓ 3D voyage: 4 beaches, manual helm, pause, anchor, timeout and restart');
