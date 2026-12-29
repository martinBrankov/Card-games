import { RABBIT_KIT, RabbitView, type Settings } from '../../components';
import { AdventureDialog } from '../base/AdventureDialog';
import { memoryStorage, type GameStorage } from '../base/GameStorage';
import { Game } from '../base/Game';
import { GameFactory } from '../base/GameFactory';
import type { GameHost, SceneSize } from '../base/GameHost';
import { RABBIT_TEXTS, STAGES } from './config';
import { COURSE, GEMS, PADS, ENEMIES } from './level';
import { HEARTS, fresh, HIT_S, type Run } from './moves';
import { restore, save } from './checkpoint';
import { RabbitLogic } from './RabbitLogic';

const WON = 'super-rabbit.savedForest';
const SAVE = 'super-rabbit.door.v1';
const slot = (level: number) => level === 1 ? SAVE : SAVE + '.' + level;
const roles = RABBIT_KIT.map(key => key[0].toUpperCase() + key.slice(1));
/** 0 = the first forest and what every level uses, 1–4 = the region of a later level. */
const regionOf = (role: string) => 1 + ['Amber', 'Glacier', 'Lagoon', 'Tempest'].findIndex((region) => role.startsWith(region));
type Config = { assetPack: string };

const fill = (text: string, values: Record<string, number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));

class RabbitFactory extends GameFactory<Config, RabbitView, RabbitLogic> {
    protected readonly assetRoles = [];
    // In the order they load behind the game: the first forest, then the four regions as the player reaches them.
    protected readonly optionalAssetRoles = ['Forest', 'Ground', 'Ledge', 'Tree', 'Bush', 'Carrot', 'Gem', 'Heart', 'Ogre', 'Bat', 'Gate', 'Door', 'Coin', 'Key', 'Acorn', 'Feather', 'Moon', 'Sun',
        'Magic', 'Ember', 'EmberLedge', 'Moss', 'MossLedge', 'Frost', 'FrostLedge', 'Shade', 'ShadeLedge', 'Scarab', 'ScarabLedge', ...[...roles].sort((a, b) => regionOf(a) - regionOf(b))].map((name) => 'rabbit' + name);
    createComponents() {
        const art = (name: string) => this.optionalAsset('rabbit' + name);
        return this.create(RabbitView, {
            texts: RABBIT_TEXTS,
            models: this.host.packUrl('super-rabbit'),
            end: COURSE.end,
            pads: PADS,
            hearts: HEARTS,
            castSeconds: HIT_S,
            assets: {
                ...Object.fromEntries(RABBIT_KIT.map((key, i) => [key, art(roles[i])])),
                magic: art('Magic'), ember: art('Ember'), emberLedge: art('EmberLedge'),
                moss: art('Moss'), mossLedge: art('MossLedge'),
                frost: art('Frost'), frostLedge: art('FrostLedge'),
                shade: art('Shade'), shadeLedge: art('ShadeLedge'),
                scarab: art('Scarab'), scarabLedge: art('ScarabLedge'),
                forest: art('Forest'), ground: art('Ground'), ledge: art('Ledge'), tree: art('Tree'), bush: art('Bush'),
                carrot: art('Carrot'), gem: art('Gem'), heart: art('Heart'), ogre: art('Ogre'), bat: art('Bat'), gate: art('Gate'), door: art('Door'),
                coin: art('Coin'), key: art('Key'), acorn: art('Acorn'), feather: art('Feather'), moon: art('Moon'), sun: art('Sun'),
            },
        });
    }
    createLogic() {
        return new RabbitLogic();
    }
}

/** „Супер Заек“: a side-scrolling platformer with a 3D hero. */
export class RabbitGame extends Game<Config, { restart: void }, { jump: void; swing: void; carrot: void; gem: void; heal: void; beat: void; hurt: void; win: void; lose: void }> {
    private readonly factory: RabbitFactory;
    private readonly dialog = new AdventureDialog(this.host);
    private view!: RabbitView;
    private logic!: RabbitLogic;
    private checkpoint?: string;
    private readonly testing: boolean;
    private readonly progress: GameStorage;
    private readonly suspended = new Map<number, Run>();

    // On the oak map the same button opens the platform's rules, sound and lobby menu.
    override get hasMenu() {
        return super.hasMenu && !this.logic.snapshot?.context.mapOpen;
    }

    constructor(settings: Settings<Config>, host: GameHost) {
        super('SuperRabbit', { assetPack: 'gold' }, settings, host);
        this.testing = host.page.param('rabbitTest') === '1';
        this.progress = this.testing ? memoryStorage() : host.storage;
        this.factory = new RabbitFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    protected build() {
        this.view = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(this.view);
        this.listen(this.view.output.on('choose'), level => {
            if (this.current.mapOpen && !this.host.menuOpen) this.select(level, this.current.completed);
        });
        this.listen(this.view.output.on('hold'), (held) => this.logic.send({ type: 'hold', held }));
        this.listen(this.view.output.on('press'), (key) => {
            if (!this.host.menuOpen) this.logic.send({ type: 'press', key });
        });
        this.listen(this.view.output.on('pause'), () => {
            if (this.host.menuOpen || this.current.mapOpen) return;
            if (this.dialog.open) this.dialog.confirm(this.current.phase === 'pause');
            else this.logic.send({ type: 'pause' });
        });
        this.listen(this.host.page.hidden$, (hidden) => {
            if (hidden && this.logic.snapshot?.context.phase === 'playing' && !this.current.mapOpen) this.logic.send({ type: 'pause' });
        });
        this.useMenu(null, () => {
            const run = this.current;
            if (run.phase !== 'playing' || run.mapOpen) return;
            const paused: Run = { ...run, mapOpen: true, bagOpen: false, held: { dir: 0, hit: false }, jumpWish: 0, hitWish: 0 };
            this.suspended.set(run.level, paused);
            this.logic.send({ type: 'restore', run: paused });
        });
        this.onCommand('restart', () => this.restart());
    }

    protected layout(size: SceneSize) {
        this.view.commands.emit('resize', size);
    }

    protected run() {
        this.logic.start(undefined);
        const won = this.progress.get(WON);
        const completed = won === 'yes' ? 1 : /^[1-5]$/.test(won ?? '') ? Number(won) : 0;
        const selected = Number(this.progress.get('super-rabbit.selected'));
        this.select(selected >= 1 && selected <= Math.min(completed+1,5) && Number.isInteger(selected) ? selected : Math.min(completed+1,5), completed);
        let revival = 0;
        let previous = this.current;
        this.listen(this.logic.state$, ({ context }) => {
            if (!context.mapOpen && context.checkpoint && context.checkpoint !== previous.checkpoint && context.time > 0) {
                this.checkpoint = save(context);
                this.progress.set(slot(context.level), this.checkpoint);
            }
            this.view.commands.emit('frame', context);
            this.announce(previous, context);
            previous = context;
            if (context.phase !== 'won') revival = 0;
            if (context.phase === 'playing') this.dialog.clear();
            else if (context.phase !== 'won') this.showDialog(context);
        });
        let last = 0;
        this.listen(this.sceneFrames(), ({ timestamp }) => {
            const dt = last ? Math.min(0.09, (timestamp - last) / 1000) : 0;
            last = timestamp;
            if (!this.host.menuOpen && this.current.phase === 'won' && revival < 5.2) {
                revival += dt;
                this.view.commands.emit('revival', revival);
                if (revival >= 5.2) this.showDialog(this.current);
            }
            if (!this.host.menuOpen && this.current.phase === 'playing' && !this.current.mapOpen) this.logic.send({ type: 'frame', dt });
        });
    }

    private get current(): Run {
        return this.logic.snapshot!.context;
    }

    private announce(before: Run, now: Run) {
        if (now.mapOpen || now.time < before.time) return; // a new run
        if (now.jumps > before.jumps) this.notify('jump');
        if (now.swings > before.swings) this.notify('swing');
        if (now.kills > before.kills) this.notify('beat');
        if (now.gems > before.gems || now.relics.length > before.relics.length) this.notify('gem');
        else if (now.carrots > before.carrots || now.coins > before.coins) this.notify('carrot');
        if (now.hearts > before.hearts) this.notify('heal');
        else if (now.hearts < before.hearts) this.notify('hurt');
        if (now.phase !== before.phase && now.phase === 'won') {
            this.suspended.delete(now.level);
            this.progress.set(WON, String(Math.max(now.completed, now.level)));
            this.progress.set('super-rabbit.selected', String(Math.min(5, now.level+1)));
            this.progress.set(slot(now.level), null);
            this.notify('win');
        }
        if (now.phase !== before.phase && now.phase === 'lost') this.notify('lose');
    }

    private select(level: number, completed: number) {
        if (!Number.isInteger(level) || level < 1 || level > (this.testing ? 5 : Math.min(5, completed + 1))) return;
        const saved = this.progress.get(slot(level));
        const run = restore(saved);
        this.checkpoint = run?.level === level && saved ? saved : undefined;
        this.progress.set('super-rabbit.selected', String(level));
        this.logic.send({type:'restore',run:{ ...(this.suspended.get(level) ?? (this.checkpoint && run ? run : fresh(level))), mapOpen:true, completed, testing: this.testing }});
    }

    private restart(next = false) {
        this.suspended.delete(this.current.level);
        this.checkpoint = undefined;
        this.progress.set(slot(this.current.level), null);
        if (next) this.select(Math.min(this.current.level+1,5), this.testing ? 0 : Math.max(this.current.level,this.current.completed));
        else this.logic.send({ type:'restart' });
    }

    private showDialog(s: Run) {
        const t = RABBIT_TEXTS;
        const paused = s.phase === 'pause';
        this.dialog.show({
            title: paused ? t.pause : s.phase === 'won' ? (s.level===5 ? 'Гората е спасена!' : t.won) : t.lost,
            summary: {
                caption: STAGES[s.level-1],
                lines: [s.phase === 'won' ? 'Петте реликви съживиха клона.' : fill(t.result, { gems: s.gems, allGems: GEMS, kills: s.kills, foes: ENEMIES, coins: s.coins, relics: s.relics.length })],
                progress: { label: t.gems, count: s.gems, total: GEMS, elapsed: Math.floor(s.time) },
            },
            resume: paused ? t.resume : undefined,
            restart: paused ? t.restart : s.phase === 'won' ? t.next : this.checkpoint ? 'От последната врата' : t.again,
        }, action => {
            if (action === 'resume') return this.logic.send({ type: 'pause' });
            const run = s.phase === 'lost' && restore(this.checkpoint ?? null);
            if (run) this.logic.send({ type: 'restore', run: {...run, completed:this.current.completed, testing: this.testing} });
            else this.restart(s.phase === 'won');
        });
    }

    protected teardown() {
        this.dialog.clear();
        this.logic?.destroy();
        if (this.view) {
            this.host.scene.remove(this.view);
            this.view.destroy();
        }
    }
}
