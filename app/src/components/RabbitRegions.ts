// Each region pairs the five relic trails and equipment room with its own scenery.
export const WORLDS = [
    {
        names: ['Кехлибарена мина', 'Меден лабиринт', 'Кленов храм', 'Старата леярна', 'Златни извори', 'Дънерът на гмуркача'],
        portraits: ['amberPortrait', 'amberPortraitPath0', 'amberPortraitPath1', 'amberPortraitPath2', 'amberPortraitPath3', 'amberPortraitPool', 'amberPortraitDive'],
        grove: 'amberGrove',
        thicket: 'amberThicket',
        door: 'amberDoor',
        arch: 'amberArch',
        pad: 'amberPad',
        rungs: 'amberRungs',
        pillar: 'amberPillar',
        exit: 'amberExit',
        cluster: 'amberCluster',
        crag: 'amberCrag',
        chain: 'amberChain',
        depth: 'amberDepth',
        pool: 'amberPool',
        paths: ['amberPath0', 'amberPath1', 'amberPath2', 'amberPath3'],
        steps: ['amberStep0', 'amberStep1', 'amberStep2', 'amberStep3'],
    },
    {
        names: ['Ледената зала', 'Лилав водопад', 'Северно сияние', 'Снежният замък', 'Под ледника', 'Ледена станция'],
        portraits: ['glacierPortrait', 'glacierPortraitPath0', 'glacierPortraitPath1', 'glacierPortraitPath2', 'glacierPortraitPath3', 'glacierPortraitPool', 'glacierPortraitDive'],
        grove: 'glacierGrove',
        thicket: 'glacierThicket',
        door: 'glacierDoor',
        arch: 'glacierArch',
        pad: 'glacierPad',
        rungs: 'glacierRungs',
        pillar: 'glacierPillar',
        exit: 'glacierExit',
        cluster: 'glacierCluster',
        crag: 'glacierCrag',
        chain: 'glacierChain',
        depth: 'glacierDepth',
        pool: 'glacierPool',
        paths: ['glacierPath0', 'glacierPath1', 'glacierPath2', 'glacierPath3'],
        steps: ['glacierStep0', 'glacierStep1', 'glacierStep2', 'glacierStep3'],
    },
    {
        names: ['Розовият риф', 'Пиратски залив', 'Потъналият кораб', 'Зелена лагуна', 'Дворецът на перлите', 'Корална станция'],
        portraits: ['lagoonPortrait', 'lagoonPortraitPath0', 'lagoonPortraitPath1', 'lagoonPortraitPath2', 'lagoonPortraitPath3', 'lagoonPortraitPool', 'lagoonPortraitDive'],
        grove: 'lagoonGrove',
        thicket: 'lagoonThicket',
        door: 'lagoonDoor',
        arch: 'lagoonArch',
        pad: 'lagoonPad',
        rungs: 'lagoonRungs',
        pillar: 'lagoonPillar',
        exit: 'lagoonExit',
        cluster: 'lagoonCluster',
        crag: 'lagoonCrag',
        chain: 'lagoonChain',
        depth: 'lagoonDepth',
        pool: 'lagoonPool',
        paths: ['lagoonPath0', 'lagoonPath1', 'lagoonPath2', 'lagoonPath3'],
        steps: ['lagoonStep0', 'lagoonStep1', 'lagoonStep2', 'lagoonStep3'],
    },
    {
        names: ['Катакомби', 'Небесни руини', 'Аметистова мина', 'Затъмнение', 'Черният вир', 'Тъмната цистерна'],
        portraits: ['tempestPortrait', 'tempestPortraitPath0', 'tempestPortraitPath1', 'tempestPortraitPath2', 'tempestPortraitPath3', 'tempestPortraitPool', 'tempestPortraitDive'],
        grove: 'tempestGrove',
        thicket: 'tempestThicket',
        door: 'tempestDoor',
        arch: 'tempestArch',
        pad: 'tempestPad',
        rungs: 'tempestRungs',
        pillar: 'tempestPillar',
        exit: 'tempestExit',
        cluster: 'tempestCluster',
        crag: 'tempestCrag',
        chain: 'tempestChain',
        depth: 'tempestDepth',
        pool: 'tempestPool',
        paths: ['tempestPath0', 'tempestPath1', 'tempestPath2', 'tempestPath3'],
        steps: ['tempestStep0', 'tempestStep1', 'tempestStep2', 'tempestStep3'],
    },
] as const;


// Each pair is a landmark behind the trail and a low silhouette in front of it.
// Columns follow the five relics and the equipment chamber.
export const TRAIL_PLANES = [
    [
        ['basaltSpire', 'basaltBank'], ['hollowSpire', 'hollowBank'], ['icebergSpire', 'icebergBank'],
        ['obeliskSpire', 'obeliskBank'], ['sandstoneSpire', 'sandstoneBank'], ['fanCoralSpire', 'fanCoralBank'],
    ],
    [
        ['clockworkSpire', 'amberCluster'], ['clockworkSpire', 'clockworkBank'], ['amberGrove', 'amberThicket'],
        ['clockworkSpire', 'clockworkBank'], ['amberGrove', 'amberCluster'], ['hollowSpire', 'amberThicket'],
    ],
    [
        ['icebergSpire', 'icebergBank'], ['icebergSpire', 'glacierCluster'], ['glacierGrove', 'glacierThicket'],
        ['snowCastleSpire', 'snowCastleBank'], ['icebergSpire', 'glacierThicket'], ['snowCastleSpire', 'icebergBank'],
    ],
    [
        ['fanCoralSpire', 'lagoonThicket'], ['lagoonGrove', 'shipwreckBank'], ['shipwreckSpire', 'shipwreckBank'],
        ['lagoonGrove', 'lagoonThicket'], ['pearlSpire', 'pearlBank'], ['fanCoralSpire', 'lagoonThicket'],
    ],
    [
        ['obeliskSpire', 'tempestThicket'], ['tempestGrove', 'obeliskBank'], ['obeliskSpire', 'tempestCluster'],
        ['tempestGrove', 'tempestThicket'], ['obeliskSpire', 'obeliskBank'], ['tempestGrove', 'tempestCluster'],
    ],
] as const;

export const REEF_FISH = ['reefFish0', 'reefFish1', 'reefFish2', 'reefFish3', 'reefFish4', 'reefFish5', 'reefFish6', 'reefFish7'] as const;
export const KELP = ['kelp0', 'kelp1', 'kelp2', 'kelp3'] as const;
export const REGIONAL_ART = [...new Set(['reefFloor' as const, ...REEF_FISH, ...KELP, ...WORLDS.flatMap(w => [...w.portraits, w.grove, w.thicket, w.door, w.arch, w.pad, w.rungs, w.pillar, w.exit, w.cluster, w.crag, w.chain, w.depth, w.pool, ...w.paths, ...w.steps] as const), ...TRAIL_PLANES.flat(2)])];
