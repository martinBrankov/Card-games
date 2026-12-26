// Each region pairs the five relic trails and equipment room with its own scenery.
export const WORLDS = [
    {
        names: ['Кехлибарена мина', 'Меден лабиринт', 'Кленов храм', 'Старата леярна', 'Златни извори', 'Дънерът на гмуркача'],
        portraits: ['amberPortrait', 'amberPortraitPath0', 'amberPortraitPath1', 'amberPortraitPath2', 'amberPortraitPath3', 'amberPortraitPool', 'amberPortraitDive'],
        grove: 'amberGrove',
        thicket: 'amberThicket',
        door: 'amberDoor',
        arch: 'amberArch',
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
        ['basaltSpire', 'sandstoneBank'], ['sandstoneSpire', 'amberThicket'], ['amberGrove', 'hollowBank'],
        ['basaltSpire', 'basaltBank'], ['hollowSpire', 'amberThicket'], ['hollowSpire', 'hollowBank'],
    ],
    [
        ['icebergSpire', 'icebergBank'], ['obeliskSpire', 'icebergBank'], ['glacierGrove', 'glacierThicket'],
        ['tempestGrove', 'glacierThicket'], ['icebergSpire', 'glacierThicket'], ['icebergSpire', 'fanCoralBank'],
    ],
    [
        ['fanCoralSpire', 'lagoonThicket'], ['lagoonGrove', 'sandstoneBank'], ['fanCoralSpire', 'fanCoralBank'],
        ['lagoonGrove', 'lagoonThicket'], ['sandstoneSpire', 'fanCoralBank'], ['fanCoralSpire', 'lagoonThicket'],
    ],
    [
        ['obeliskSpire', 'tempestThicket'], ['tempestGrove', 'obeliskBank'], ['obeliskSpire', 'obeliskBank'],
        ['tempestGrove', 'tempestThicket'], ['obeliskSpire', 'fanCoralBank'], ['basaltSpire', 'obeliskBank'],
    ],
] as const;

export const REGIONAL_ART = [...new Set([...WORLDS.flatMap(w => [...w.portraits, w.grove, w.thicket, w.door, w.arch, w.rungs, w.pillar, w.exit, w.cluster, w.crag, w.chain, w.depth, w.pool, ...w.paths, ...w.steps] as const), ...TRAIL_PLANES.flat(2)])];
