# Други: Лавровият проход, Съзвучия

И двете имат **свой стил**, не „Злато“. Техническите правила от [README.md](README.md) важат.

## Лавровият проход (`laurel-pass`) · пакет `laurel-pass`

*Style for these codes: bright, polished cartoon art like a mobile strategy game, the same look as the existing map (`board.webp`): Roman soldiers in red and gold, Celts with round painted shields, warm afternoon light; units and towers seen from a 3/4 top-down angle that matches the map.*

✅ **GPT** (картините на Мартин, почистени със скрипта `app/scripts/laurel-pass/assets.py`):

| файл | какво |
|---|---|
| `board.webp` | картата с пътя, реката, портата и площадките |
| `tower-archer.webp`, `tower-ballista.webp` | кулите „Стрелци“ и „Балиста“ |
| `celt-run.webp`, `celt-walk.webp` | келт: тичане (8 кадъра) и ходене (12 кадъра) |
| `celt-heavy.webp` | тежък келт |
| `build-pad.webp` | светещото място за кула |
| `advisor.webp` | римският пълководец |
| `water.webp`, `water-flow.webp` | течащата вода |

❌ **Claude (скрипт `app/scripts/laurel-pass/units.py`, временни – изрязани и пребоядисани от другите картини или нарисувани):**

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `laurel-pass/legionary` | легионер (подкреплението) | 1:1 | прозрачен | Roman legionary standing, red tunic, bronze helmet with red crest, rectangular red shield with gold laurel, short spear; small and readable (shown about 40 px tall), 3/4 view |
| `laurel-pass/builder` | строител | 1:1 | прозрачен | Roman builder / engineer in a brown tunic and leather apron, carrying a hammer and a plank, same scale and view |
| `laurel-pass/celt-breaker` | разрушител | 1:1 | прозрачен | Big Celtic warrior in a crimson cloak with a heavy two-handed axe raised to strike, same scale as `celt-heavy` |
| `laurel-pass/celt-banner` | знак на врага | 1:1 | прозрачен | Round Celtic shield with a painted green-and-gold triskele, planted on a short pole like a flag – shows that the Celts took a tower |
| `laurel-pass/icon-reinforce` | иконка „прати войска“ | 1:1 | прозрачен | Round red-and-gold medallion with three small Roman helmets |
| `laurel-pass/icon-repair` | иконка „ремонт“ | 1:1 | прозрачен | Same medallion with a hammer |
| `laurel-pass/icon-upgrade` | иконка „надгради“ | 1:1 | прозрачен | Same medallion with a gold upward double chevron |
| `laurel-pass/icon-demolish` | иконка „събори“ | 1:1 | прозрачен | Same medallion with a cracking stone block |

❌ **Кодът рисува** (табелите горе, бутоните, картите на кулите, снарядите):

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `laurel-pass/hud-plate` | табела горе („БАЗА“, „ЗАПАС“, „ВЪЛНА“) | 3:2 широко | прозрачен | Small wooden plaque with a bronze rim and rivets, plain middle (9-slice); the game writes the text and number |
| `laurel-pass/icon-heart` | живот на базата | 1:1 | прозрачен | Red heart with a gold rim, cartoon style |
| `laurel-pass/icon-coin` | злато | 1:1 | прозрачен | Gold Roman coin (aureus) with a laurel profile, seen from the front |
| `laurel-pass/icon-swords` | вълна | 1:1 | прозрачен | Two crossed Roman swords (gladius) |
| `laurel-pass/button-pause` | пауза | 1:1 | прозрачен | Round dark-teal stone button with a bronze rim and a pause symbol (two bars) |
| `laurel-pass/button-speed` | скорост | 1:1 | прозрачен | The same round button, plain face (the game writes ×1 / ×2 / ×4) |
| `laurel-pass/shop-card` | карта на кула в магазина | 2:3 | прозрачен | Parchment card with a bronze frame and rounded corners, plain middle (the game puts the tower picture, name and price on it); 9-slice |
| `laurel-pass/menu-panel` | менюто на кулата | 3:2 широко | прозрачен | Wooden panel with a bronze rim for the tower menu (four icons in a row go on it); 9-slice |
| `laurel-pass/arrow` | стрела | 3:2 широко | прозрачен | A single arrow in flight, pointing right, thin, fletched |
| `laurel-pass/bolt` | снаряд от балиста | 3:2 широко | прозрачен | A heavy ballista bolt with an iron head, pointing right |

**По желание – ново съдържание** (от макета на Мартин; играта още ги няма, Claude ще ги добави, когато има картини):

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `laurel-pass/gate` | римската база в края на пътя | 1:1 | прозрачен | Roman stone gate with a wooden door and red banners, 3/4 view, it is what the Celts must not reach |
| `laurel-pass/tower-fire` | трета кула: огнен котел | 1:1 | прозрачен | Stone tower with a bronze cauldron of burning oil on top, same scale as the archer tower |
| `laurel-pass/tower-banner` | четвърта кула: знаме | 1:1 | прозрачен | Tower with a Roman eagle standard (aquila) and red banners that inspires nearby towers |
| `laurel-pass/scout` | вестоносец с „!“ | 1:1 | прозрачен | Young Roman messenger running with a scroll, worried face (a second character who warns about the next wave) |

## Съзвучия (`associations`) · пакет `associations`

*Style for these codes: dreamy surreal illustrations in soft gouache / watercolour, pastel night colours – indigo, peach, gold; gentle texture, poetic and a little magical.*

🟡 **Плоско (Codex, AT-30):** 12-те илюстрации на картите (`art/*.png`) – плоски кръгове и знаци.

❌ **Claude:** фонът (генерирано индигово небе със звезди). **Кодът рисува:** панела със стаите и прозореца „Нова стая“, полетата за текст, бутоните, табелките (стая, рунд, часовник, подсказки), жетоните 1 / 2 върху избраните карти, рамката на избраната карта, кръговете с инициалите на играчите.

**Поръчано (7.12.2026):** всичките 24 кода по-долу. Как се дават на Codex – [README → „Поръчка за Codex“](README.md#поръчка-за-codex-съзвучия-руни-не-се-сърди-човече).

Как ги ползва играта: шестте карти са в мрежа 3 × 2, всяка е 108 px широка на телефона (5 : 7). Затова всяка илюстрация има един голям ясен обект, който се разпознава и толкова малък. Жетонът е кръг 30 px с цифра, която пише играта. Играчите са истински хора онлайн, затова вместо портрети има кръг с техните инициали.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `associations/<име>` × 12 | картите | 2:3 | прозрачен | Illustrated card 5:7 with rounded corners filled edge to edge by the picture; no text; one big clear subject that still reads at 108 px wide. All 12 are one set (same palette, brush and rounded corners). Pictures: `moon-door` a door standing in the moon; `paper-tide` a tide of folded paper waves with a paper boat; `cloud-stairs` stairs made of clouds; `sun-key` a key shaped like the sun; `lantern-rain` a glowing lantern in the rain; `fish-moon` a fish swimming beside the moon; `hourglass-tree` a tree growing inside an hourglass; `kite-window` a kite seen behind a window; `mirror-mountain` a mountain inside a hand mirror; `orbit-garden` a small garden on an orbit around a planet; `thread-island` an island hanging on a thread; `comet-cup` a comet inside a cup |
| `associations/background` | фон | 2:3 | цял | Night sky in indigo and violet gouache with soft peach clouds and a few gold stars, calm in the middle (panels and cards go on top) |
| `associations/panel` | панел | 1:1 | прозрачен | Rounded panel of deep-indigo frosted glass with a thin gold edge, plain middle (9-slice); used for the list of rooms and the „new room“ dialog |
| `associations/field` | поле за текст | 3:2 широко | прозрачен | Long low text-input bar of dark indigo glass with a thin soft-lavender edge and rounded ends, plain even middle (9-slice) |
| `associations/plate` | табелка | 3:2 широко | прозрачен | Long low plate of indigo glass with a thin gold edge and tiny star ornaments only at the two ends, plain middle (9-slice); holds the room name, the round, the timer and the two clues |
| `associations/button` | главен бутон | 3:2 широко | прозрачен | Rounded warm-amber button with a soft glow, plain middle (9-slice) |
| `associations/button-dark` | бутон | 3:2 широко | прозрачен | The same button in deep indigo with a thin gold edge |
| `associations/button-danger` | бутон „Напусни“ | 3:2 широко | прозрачен | The same button in muted rose-red with a thin gold edge |
| `associations/chosen` | избрана карта | 2:3 | прозрачен | Glowing amber-gold outline of a 5:7 rounded card with a soft halo, transparent inside |
| `associations/correct` | позната карта | 2:3 | прозрачен | The same outline glowing soft green (a right guess when the answers are shown) |
| `associations/token` | жетон | 1:1 | прозрачен | Round amber-gold token like a small glowing coin with a thin dark rim, plain face (the game writes 1 or 2 on it) |
| `associations/token-right` | жетон (познато) | 1:1 | прозрачен | The same token in soft green |
| `associations/avatar` | кръг за играч | 1:1 | прозрачен | Round avatar disc of deep indigo with a thin gold ring and a few tiny stars near the edge, plain middle (the game writes the player's initials) |
